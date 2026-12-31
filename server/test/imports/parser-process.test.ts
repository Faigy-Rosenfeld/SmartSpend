// The parser process (ADR-0029 §4) through POST /api/v1/imports: §7 tests 14, 15, 21, the process
// part of 16, no rows sent in 22, a process that cannot start and the server's shutdown.
// Every file is synthetic and built here (ADR-0003).

import { Writable } from "node:stream";
import { MongoClient } from "mongodb";
import { describe, expect, inject, it, vi } from "vitest";
import { validatesAgainst } from "../helpers/contract.js";
import { isAlive, useEntries, type Recorded } from "../helpers/parser-entries.js";
import { builtFile } from "../helpers/parser.js";
import { tx, workbookBuffer, zip } from "../import/isracard/helpers.js";
import { file14, file15, file21, file22 } from "../import/parser-files.js";
import { useImportsApp, type ImportsHarness, type Reply } from "./helpers.js";

const setup = useImportsApp();
const entries = useEntries();

/** A small valid file, told apart by the merchant name. */
const fileNamed = (name: string): Buffer =>
  workbookBuffer({ rows: [tx("02.01.00", name, 5, { voucher: name })] });

async function recordedApp() {
  const recorded = entries.recordedParser();
  const harness = await setup({ parserEntry: recorded.url });
  const sourceId = await harness.createSource(harness.first);
  const upload = (file: Buffer) => harness.upload(harness.first, sourceId, file);
  return { ...harness, recorded, upload };
}

async function expectNothingStored({
  imports,
  rows,
}: Pick<ImportsHarness, "imports" | "rows">): Promise<void> {
  expect(await imports.countDocuments()).toBe(0);
  expect(await rows.countDocuments()).toBe(0);
}

function expectError(response: Reply<unknown>, status: number, code: string): void {
  expect(response.status).toBe(status);
  expect(response.body).toMatchObject({ code, details: [] });
  expect(validatesAgainst("Error", response.body)).toBe(true);
}

const pidsOf = (records: Recorded[]): number[] =>
  records.filter((r) => r.event === "start").map((r) => r.pid);

describe("a file the parser process cannot finish", () => {
  it.each([
    ["#14", file14],
    ["#21", file21],
  ])(
    "ADR-0029 §7 %s: 422, nothing stored, and the next request is answered",
    async (_test, file) => {
      const app = await recordedApp();

      expectError(await app.upload(file()), 422, "IMPORT_FILE_UNREADABLE");

      await expectNothingStored(app);
      expect(pidsOf(app.recorded.records()).filter(isAlive)).toEqual([]);
      expect((await app.upload(fileNamed("next"))).status).toBe(201);
    },
    60_000,
  );

  it("ADR-0029 §7 #15: 422 within the time limit, others answered, no process left", async () => {
    const app = await recordedApp();
    const file = file15();
    const started = Date.now();
    let ended = false;
    const sent = app.upload(file).finally(() => {
      ended = true;
    });
    await vi.waitFor(() => expect(app.recorded.started()).toHaveLength(1), 10_000);

    expect((await app.list(app.first)).status).toBe(200);
    expect(ended).toBe(false);
    expectError(await sent, 422, "IMPORT_FILE_UNREADABLE");

    expect(Date.now() - started).toBeLessThan(20_000);
    expect(pidsOf(app.recorded.records()).filter(isAlive)).toEqual([]);
    // It gave no answer of its own: the time limit ended it.
    expect(app.recorded.records().filter((r) => r.event === "sent")).toMatchObject([
      { type: "ready" },
    ]);
    await expectNothingStored(app);
  }, 60_000);
});

describe("ADR-0029 §7 #16: two uploads at once", () => {
  it("never have two parser processes, and each gets its own result", async () => {
    const app = await recordedApp();

    const responses = await Promise.all(["first", "second"].map((n) => app.upload(fileNamed(n))));

    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    expect(responses.map((response) => response.body.sample?.[0]?.["description"])).toEqual([
      "first",
      "second",
    ]);
    expect(app.recorded.started().map((r) => r.othersAlive)).toEqual([0, 0]);
  }, 30_000);
});

describe("ADR-0029 §7 #22: what the parser process sends", () => {
  it.each([
    ["merchant name", tx("02.01.00", "SHARED-TEXT", 5, { voucher: "1" })],
    ["voucher number", tx("02.01.00", "name", 5, { voucher: "SHARED-TEXT" })],
  ])(
    "is only a code, no rows, for one long text as %s",
    async (_field, row) => {
      const app = await recordedApp();

      expectError(await app.upload(file22(row)), 422, "IMPORT_FILE_UNREADABLE");

      expect(app.recorded.records().filter((r) => r.event === "sent")).toMatchObject([
        { type: "ready", keys: ["type"] },
        { type: "rejected", keys: ["type", "code"] },
      ]);
      await expectNothingStored(app);
    },
    60_000,
  );
});

describe("a parser process that cannot start", () => {
  it("gives 500, not a file error, and nothing is stored", async () => {
    const app = await setup({ parserEntry: new URL("./no-such-file.js", import.meta.url) });
    const sourceId = await app.createSource(app.first);

    expectError(await app.upload(app.first, sourceId, zip({ a: "b" })), 500, "INTERNAL_ERROR");

    await expectNothingStored(app);
  });
});

describe("a fault of ours in the parser process", () => {
  it("gives 500, and only the error's class name is sent and logged", async () => {
    const parserModule = builtFile("import/templates/isracard/index.js").href;
    const faulty = entries.recordedParser(`
      const { isracardAdapter } = await import(${JSON.stringify(parserModule)});
      class InventedFault extends Error {}
      isracardAdapter.parse = () => {
        throw new InventedFault("INVENTED_CONTENT");
      };
    `);
    let log = "";
    const logStream = new Writable({
      write(chunk, _encoding, done) {
        log += String(chunk);
        done();
      },
    });
    const app = await setup({ parserEntry: faulty.url, logLevel: "error", logStream });
    const sourceId = await app.createSource(app.first);

    expectError(await app.upload(app.first, sourceId, fileNamed("faulty")), 500, "INTERNAL_ERROR");

    expect(faulty.records().filter((r) => r.event === "sent")).toMatchObject([
      { type: "ready" },
      { type: "failed", keys: ["type", "errorClass"] },
    ]);
    expect(log).toContain('"errorClass":"InventedFault"');
    expect(log).not.toContain("INVENTED_CONTENT");
    await expectNothingStored(app);
  }, 30_000);
});

describe("the server's shutdown with uploads in flight", () => {
  it("ends the process and answers 503 to the running and waiting uploads", async () => {
    const stays = entries.entry(`
      process.once("message", () => setInterval(() => {}, 1000));
      process.send({ type: "ready" });
    `);
    const harness = await setup({ parserEntry: stays.url });
    const sourceId = await harness.createSource(harness.first);
    // One is parsed, three wait; the fifth is refused, which shows that the four are in place.
    const sent = [1, 2, 3, 4, 5].map((n) =>
      harness.upload(harness.first, sourceId, fileNamed(`upload-${n}`)),
    );
    expectError(await Promise.race(sent), 503, "SERVICE_UNAVAILABLE");
    await vi.waitFor(() => expect(stays.started()).toHaveLength(1), 10_000);
    const [pid] = pidsOf(stays.records());

    await harness.app.close();

    expect(isAlive(pid ?? 0)).toBe(false);
    for (const response of await Promise.all(sent)) {
      expectError(response, 503, "SERVICE_UNAVAILABLE");
    }
    expect(stays.started()).toHaveLength(1);
    // The app closed its own database client.
    const client = new MongoClient(inject("mongoUri"));
    const db = client.db(harness.dbName);
    await expectNothingStored({
      imports: db.collection("imports"),
      rows: db.collection("import_rows"),
    });
    await client.close();
  }, 30_000);
});
