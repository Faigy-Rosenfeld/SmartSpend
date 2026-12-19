// Upload -> preview (AC-02.1, .9, .10, .12, .13, .19, .20, .21, .23, .24) with the synthetic fixtures.
import { readdirSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { validatesAgainst } from "../helpers/contract.js";
import { captureLogs } from "../helpers/log-capture.js";
import { HEADERS, tx, workbookBuffer, zip } from "../import/isracard/helpers.js";
import { expected, fixtureBytes, sampleOf, useImportsApp, type Expected } from "./helpers.js";

const setup = useImportsApp();

const scenarios = readdirSync(new URL("../fixtures/isracard/", import.meta.url))
  .filter((name) => name.endsWith(".expected.json"))
  .map((name) => expected(name.replace(".expected.json", "")));
const previews = scenarios.filter((scenario) => scenario.result === "preview");
const rejections = scenarios.filter((scenario) => scenario.result === "rejected");

const rowEntries = (scenario: Expected) =>
  scenario.rows.filter((row) => row.outcome === "accepted");

describe("AC-02.1 / AC-02.19 the preview equals the fixture's expected.json", () => {
  it.each(previews.map((scenario) => [scenario.scenario, scenario] as const))(
    "%s",
    async (_name, scenario) => {
      const { first, createSource, upload, importFixture, transactions } = await setup();
      const sourceId = await createSource(first);
      for (const earlier of scenario.importAfter) await importFixture(first, sourceId, earlier);
      const before = await transactions.countDocuments();

      const response = await upload(first, sourceId, fixtureBytes(scenario.scenario));

      expect(response.status).toBe(201);
      const { body } = response;
      expect(body.status).toBe("previewed");
      expect(body.sourceId).toBe(sourceId);
      expect(body.counts).toEqual({ ...scenario.counts, imported: 0 });
      expect(body.counts.totalRows).toBe(
        body.counts.accepted + body.counts.rejected + body.counts.duplicates,
      );
      expect(body.dateRange).toEqual(scenario.dateRange);
      expect(body.rejectedRows).toEqual(scenario.rejectedRows);
      expect(body.sample).toEqual(rowEntries(scenario).slice(0, 20).map(sampleOf));
      expect(validatesAgainst("ImportDetail", body)).toBe(true);
      expect(await transactions.countDocuments()).toBe(before);
    },
  );

  it("reports the same preview in GET /imports/{id} while previewed (AC-02.19)", async () => {
    const { first, createSource, upload, get } = await setup();
    const sourceId = await createSource(first);
    const created = await upload(first, sourceId, fixtureBytes("normal-month"));
    const fetched = await get(first, created.body.id);
    expect(fetched.status).toBe(200);
    expect(fetched.body).toEqual(created.body);
  });

  it("keeps the first 20 accepted rows as the sample and the first 100 rejected rows", async () => {
    const { first, createSource, upload, rows } = await setup();
    const sourceId = await createSource(first);
    const file = workbookBuffer({
      rows: [
        ...Array.from({ length: 25 }, (_, n) => tx("02.01.00", `בית עסק ${n}`, 10 + n)),
        ...Array.from({ length: 120 }, (_, n) =>
          tx("03.01.00", 'חו"ל', 5, { d: "$", e: 5, f: "$", voucher: `9${n}` }),
        ),
      ],
    });

    const response = await upload(first, sourceId, file);

    expect(response.status).toBe(201);
    expect(response.body.counts).toMatchObject({ totalRows: 145, accepted: 25, rejected: 120 });
    expect(response.body.sample).toHaveLength(20);
    expect(response.body.sample?.[0]?.["description"]).toBe("בית עסק 0");
    expect(response.body.sample?.[19]?.["description"]).toBe("בית עסק 19");
    expect(response.body.rejectedRows).toHaveLength(100);
    expect(response.body.rejectedRows[0]).toEqual({ rowNumber: 36, reason: "ROW_NON_ILS_CHARGE" });
    expect(await rows.countDocuments()).toBe(25);
  });
});

describe("AC-02.9 / AC-02.10 / AC-02.12 / AC-02.23 rejected files and rows", () => {
  it.each(rejections.map((scenario) => [scenario.scenario, scenario] as const))(
    "%s -> 422 and nothing stored",
    async (_name, scenario) => {
      const { first, createSource, upload, imports, rows } = await setup();
      const sourceId = await createSource(first);

      const response = await upload(first, sourceId, fixtureBytes(scenario.scenario));

      expect(response.status).toBe(scenario.error?.httpStatus);
      expect(response.body).toMatchObject({ code: scenario.error?.code, details: [] });
      expect(validatesAgainst("Error", response.body)).toBe(true);
      expect(await imports.countDocuments()).toBe(0);
      expect(await rows.countDocuments()).toBe(0);
    },
  );

  const files: [string, () => Buffer, string][] = [
    [
      "a text file named .xlsx",
      () => Buffer.from("plain text, not a workbook\n"),
      "IMPORT_UNSUPPORTED_TEMPLATE",
    ],
    [
      "a CSV",
      () => Buffer.from("date,merchant,amount\n2000-01-02,Example,5\n"),
      "IMPORT_UNSUPPORTED_TEMPLATE",
    ],
    ["an empty file", () => Buffer.alloc(0), "IMPORT_UNSUPPORTED_TEMPLATE"],
    [
      "an edited export (changed headers)",
      () => workbookBuffer({ headers: [...HEADERS].reverse() }),
      "IMPORT_UNSUPPORTED_TEMPLATE",
    ],
    [
      "a macro-enabled workbook",
      () => zip({ "[Content_Types].xml": "<Types/>", "xl/vbaProject.bin": "invented" }),
      "IMPORT_MACRO_ENABLED_FILE",
    ],
    [
      "a zip that is not a workbook",
      () => zip({ "readme.txt": "invented" }),
      "IMPORT_FILE_UNREADABLE",
    ],
  ];
  it.each(files)("%s -> 422 and nothing stored", async (_label, makeFile, code) => {
    const { first, createSource, upload, imports, rows } = await setup();
    const sourceId = await createSource(first);

    const response = await upload(first, sourceId, makeFile(), "sample-statement.xlsx");

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code, details: [] });
    expect(await imports.countDocuments()).toBe(0);
    expect(await rows.countDocuments()).toBe(0);
  });

  it("names the supported source in the unsupported-template message", async () => {
    const { first, createSource, upload } = await setup();
    const response = await upload(first, await createSource(first), Buffer.from("text"));
    expect((response.body as unknown as { message: string }).message).toContain("Isracard");
  });

  it("returns only rowNumber and reason for a rejected row, and accepts a charged amount of 0", async () => {
    const { first, createSource, upload } = await setup();
    const file = workbookBuffer({
      rows: [
        tx("02.01.00", "חנות סודית", 7, { d: "$", e: 7, f: "$", voucher: "1" }),
        tx("03.01.00", "קפה", 4, { e: 0, voucher: "2", h: "הנחה ₪4.00" }),
        tx("בדיקה", "תאריך שבור", 5, { voucher: "3" }),
      ],
    });
    const response = await upload(first, await createSource(first), file);
    expect(response.status).toBe(201);
    expect(response.body.counts).toMatchObject({ totalRows: 3, accepted: 1, rejected: 2 });
    for (const rejected of response.body.rejectedRows) {
      expect(Object.keys(rejected).sort()).toEqual(["reason", "rowNumber"]);
    }
    expect(JSON.stringify(response.body)).not.toContain("חנות סודית");
    expect(response.body.sample?.[0]).toMatchObject({ amountMinor: 0 });
  });

  it.each([
    ["N > M", "תשלום 4 מתוך 3", 1],
    ["N = 0", "תשלום 0 מתוך 3", 1],
    ["M = 0", "תשלום 1 מתוך 0", 1],
    ["1 <= N <= M", "תשלום 3 מתוך 3", 0],
  ])("AC-02.23 an installment row with %s through the API", async (_label, text, rejected) => {
    const { first, createSource, upload } = await setup();
    const file = workbookBuffer({
      rows: [
        tx("02.01.00", "תשלומים", 30, { e: 10, voucher: "77", h: text }),
        tx("03.01.00", "אחר", 5),
      ],
    });
    const response = await upload(first, await createSource(first), file);
    expect(response.status).toBe(201);
    expect(response.body.counts).toMatchObject({ totalRows: 2, accepted: 2 - rejected, rejected });
    if (rejected) {
      expect(response.body.rejectedRows).toEqual([
        { rowNumber: 11, reason: "ROW_INVALID_INSTALLMENT" },
      ]);
    }
  });
});

describe("AC-02.13 / AC-02.20 / AC-02.21 / AC-02.24 what is stored", () => {
  it("stores pending rows with installment fields and purchaseDate, none of them returned", async () => {
    const { first, createSource, upload, rows, get } = await setup();
    const sourceId = await createSource(first);
    const created = await upload(first, sourceId, fixtureBytes("installment-month-2"));

    const stored = await rows.find({}).sort({ rowNumber: 1 }).toArray();
    expect(stored).toHaveLength(2);
    expect(stored[0]).toMatchObject({
      transactionDate: "2001-02-15",
      purchaseDate: "2000-12-28",
      installmentNumber: 2,
      installmentCount: 3,
      isDuplicate: false,
    });
    expect(stored[1]).toMatchObject({ installmentNumber: null, installmentCount: null });
    expect(stored[0]?.["expiresAt"]).toEqual(
      new Date(Date.parse(created.body.createdAt) + 86_400_000),
    );
    for (const forbidden of [
      "purchaseDate",
      "installmentNumber",
      "installmentCount",
      "reference",
    ]) {
      expect(JSON.stringify((await get(first, created.body.id)).body)).not.toContain(forbidden);
    }
  });

  it("creates the TTL index on pending rows", async () => {
    const { first, createSource, upload, rows } = await setup();
    await upload(first, await createSource(first), fixtureBytes("normal-month"));
    const indexes = await rows.indexes();
    expect(indexes.find((index) => index.key["expiresAt"] === 1)?.expireAfterSeconds).toBe(0);
  });

  it("stores no card number, no file name and no raw file anywhere (AC-02.13, AC-02.20)", async () => {
    const { first, createSource, upload, db, mongoClient } = await setup();
    const sourceId = await createSource(first);
    const filename = "my-secret-statement-name.xlsx";
    expect((await upload(first, sourceId, fixtureBytes("normal-month"), filename)).status).toBe(
      201,
    );

    const dump: string[] = [];
    for (const { name } of await db.listCollections().toArray()) {
      for (const doc of await db.collection(name).find({}).toArray()) {
        const hashes = new Set(["fingerprint", "passwordHash", "tokenHash"]);
        const kept = Object.entries(doc).filter(([key]) => !hashes.has(key));
        dump.push(JSON.stringify(Object.fromEntries(kept)));
      }
    }
    const text = dump.join("\n");
    for (const forbidden of [
      filename,
      "my-secret-statement",
      "כרטיס לדוגמה",
      "ישראלה",
      " - 0000",
    ]) {
      expect(text).not.toContain(forbidden);
    }
    expect(text).not.toContain("PK");
    expect(await mongoClient.db(db.databaseName).collection("imports").countDocuments()).toBe(1);
  });

  it("writes no description, file name or file content to the logs, and none to error bodies (AC-02.17)", async () => {
    const logs = captureLogs();
    const { first, createSource, upload, commit } = await setup({
      logLevel: "trace",
      logStream: logs.stream,
    });
    const sourceId = await createSource(first);
    const filename = "my-secret-statement-name.xlsx";
    const created = await upload(first, sourceId, fixtureBytes("normal-month"), filename);
    await commit(first, created.body.id);
    const rejected = await upload(first, sourceId, Buffer.from("מזהה-סודי-בקובץ"), filename);

    const text = logs.text();
    expect(text.length).toBeGreaterThan(0);
    for (const forbidden of [
      "חנות לדוגמה",
      "סופר דוגמה",
      "EXAMPLE FUEL",
      filename,
      "מזהה-סודי-בקובץ",
    ]) {
      expect(text).not.toContain(forbidden);
    }
    expect(JSON.stringify(rejected.body)).not.toContain("מזהה-סודי-בקובץ");
    expect(JSON.stringify(rejected.body)).not.toContain(filename);
  });
});

describe("upload validation", () => {
  it("requires authentication (401) before anything is read", async () => {
    const { upload } = await setup();
    const response = await upload(undefined, "0".repeat(24), fixtureBytes("normal-month"));
    expect(response.status).toBe(401);
  });

  it("returns 400 VALIDATION_FAILED for a missing file or a missing sourceId", async () => {
    const { first, createSource, upload } = await setup();
    const sourceId = await createSource(first);
    const noFile = await upload(first, sourceId, undefined);
    expect(noFile.status).toBe(400);
    expect(noFile.body).toMatchObject({
      code: "VALIDATION_FAILED",
      details: [{ field: "file", code: "REQUIRED" }],
    });
    const noSource = await upload(first, undefined, fixtureBytes("normal-month"));
    expect(noSource.status).toBe(400);
    expect(noSource.body).toMatchObject({ details: [{ field: "sourceId", code: "REQUIRED" }] });
  });

  it("returns 400 for an unknown part and for a non-multipart body", async () => {
    const { first, createSource, send, client } = await setup();
    const sourceId = await createSource(first);
    const { multipartBody } = await import("./helpers.js");
    const extra = await send<{ code: string; details: unknown }>(
      "POST",
      "/api/v1/imports",
      first,
      multipartBody([
        { name: "sourceId", value: sourceId },
        { name: "file", file: fixtureBytes("normal-month") },
        { name: "note", value: "x" },
      ]),
    );
    expect(extra.status).toBe(400);
    expect(extra.body).toMatchObject({
      code: "VALIDATION_FAILED",
      details: [{ field: "note", code: "UNKNOWN_FIELD" }],
    });
    const json = await client.call("POST", "/api/v1/imports", { token: first.token, body: {} });
    expect(json.status).toBe(400);
  });

  it("rejects a multipart body on a JSON route: the multipart parser is only on POST /imports", async () => {
    const { first, send, sources } = await setup();
    const { multipartBody } = await import("./helpers.js");
    const response = await send(
      "POST",
      "/api/v1/import-sources",
      first,
      multipartBody([{ name: "name", value: "Sample Card" }]),
    );
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect(await sources.countDocuments()).toBe(0);
  });
});

describe("a failed preview leaves no history record", () => {
  it("inserts the pending rows before the import record, so a failed row insert stores no record", async () => {
    const { createImportsRepository } = await import("../../src/import/repository.js");
    const { ObjectId } = await import("mongodb");
    const insertOne = vi.fn(() => Promise.resolve({}));
    const insertMany = vi.fn(() => Promise.reject(new Error("row chunk failed")));
    const repository = createImportsRepository({
      collections: () =>
        Promise.resolve({
          imports: { insertOne },
          rows: { insertMany },
        } as unknown as Awaited<
          ReturnType<Parameters<typeof createImportsRepository>[0]["collections"]>
        >),
    });
    const record = { _id: new ObjectId() } as never;
    const rows = [{ _id: new ObjectId() }] as never[];

    await expect(repository.insertImport(record, rows)).rejects.toThrow("row chunk failed");

    expect(insertMany).toHaveBeenCalledTimes(1);
    expect(insertOne).not.toHaveBeenCalled();
  });
});
