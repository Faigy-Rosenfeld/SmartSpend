// ADR-0029 §4 (the upload queue) through POST /api/v1/imports: §7 test 25 and the queue part of 16.
// The parser is a fake that holds each call until the test lets it go. Synthetic data only (ADR-0003).

import type { ServerResponse } from "node:http";
import { connect, type Socket } from "node:net";
import { describe, expect, it, vi } from "vitest";
import { ImportFileError, type FileParser } from "../../src/import/adapter.js";
import { isracardAdapter } from "../../src/import/templates/isracard/index.js";
import { tx, workbookBuffer } from "../import/isracard/helpers.js";
import { IMPORTS, multipartBody, useImportsApp } from "./helpers.js";

const setup = useImportsApp();

/** A file with one row, told apart by the merchant name. */
const fileNamed = (name: string): Buffer =>
  workbookBuffer({ rows: [tx("02.01.00", name, 5, { voucher: name })] });

const nameIn = (file: Buffer): string =>
  isracardAdapter.parse(file).rows[0]?.description ?? "unreadable";

interface HeldCall {
  name: string;
  succeed: () => void;
  fail: (error: Error) => void;
}

function heldParser() {
  const calls: HeldCall[] = [];
  let running = 0;
  let mostAtOnce = 0;
  const parser: FileParser = (file) => {
    running += 1;
    mostAtOnce = Math.max(mostAtOnce, running);
    return new Promise((resolve, reject) => {
      calls.push({
        name: nameIn(file),
        succeed: () => {
          running -= 1;
          resolve(isracardAdapter.parse(file));
        },
        fail: (error) => {
          running -= 1;
          reject(error);
        },
      });
    });
  };
  const call = (index: number): Promise<HeldCall> =>
    vi.waitFor(() => {
      const found = calls[index];
      if (!found) throw new Error(`parse ${index} has not started`);
      return found;
    });
  return { parser, calls, call, mostAtOnce: () => mostAtOnce };
}

async function queueApp() {
  const held = heldParser();
  const harness = await setup({ fileParser: held.parser });
  const sourceId = await harness.createSource(harness.first);
  const upload = (name: string) => harness.upload(harness.first, sourceId, fileNamed(name));

  /** Five uploads at once: resolves once one of them was refused, with the other four in place. */
  const fill = async (prefix: string) => {
    const names = [1, 2, 3, 4, 5].map((n) => `${prefix}-${n}`);
    const sent = names.map(async (name) => ({ name, response: await upload(name) }));
    const refused = await Promise.race(sent);
    return { names, sent, refused };
  };

  /** Lets the calls from `from` on succeed, one after another. */
  const succeed = async (from: number, count: number) => {
    for (let index = from; index < from + count; index += 1) (await held.call(index)).succeed();
  };

  return { ...harness, held, sourceId, upload, fill, succeed };
}

/** The same upload over a real connection, so that the client can disconnect. */
async function overSockets(app: Awaited<ReturnType<typeof queueApp>>) {
  const address = await app.app.listen({ port: 0, host: "127.0.0.1" });
  const port = Number(new URL(address).port);
  const responses = new Map<string, ServerResponse>();
  app.app.server.on("request", (request, response: ServerResponse) => {
    responses.set(String(request.headers["x-upload-name"]), response);
  });

  return (name: string) => {
    const { payload, contentType } = multipartBody([
      { name: "sourceId", value: app.sourceId },
      { name: "file", file: fileNamed(name) },
    ]);
    const socket: Socket = connect(port, "127.0.0.1");
    let received = "";
    socket.on("data", (chunk) => (received += chunk.toString()));
    socket.on("error", () => undefined);
    socket.write(
      [
        `POST ${IMPORTS} HTTP/1.1`,
        "Host: localhost",
        "Connection: close",
        `Authorization: Bearer ${app.first.token}`,
        `Content-Type: ${contentType}`,
        `Content-Length: ${payload.length}`,
        `X-Upload-Name: ${name}`,
        "",
        "",
      ].join("\r\n"),
    );
    socket.write(payload);
    const status = new Promise<number>((resolve) => {
      socket.once("close", () => resolve(Number(received.split(" ")[1] ?? 0)));
    });
    const serverSawClose = () =>
      vi.waitFor(() => expect(responses.get(name)?.destroyed).toBe(true));
    return { name, status, disconnect: () => socket.destroy(), serverSawClose };
  };
}

describe("the upload queue", () => {
  it("parses one of two uploads at a time and gives each its own result", async () => {
    const { upload, held, succeed } = await queueApp();

    const sent = ["first", "second"].map(upload);
    await succeed(0, 2);
    const responses = await Promise.all(sent);

    expect(held.mostAtOnce()).toBe(1);
    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    expect(responses.map((response) => response.body.sample?.[0]?.["description"])).toEqual([
      "first",
      "second",
    ]);
  });

  it("lets one run and three wait, and refuses the fifth at once, storing nothing", async () => {
    const { fill, held, succeed, imports, rows } = await queueApp();

    const { names, sent, refused } = await fill("sample");

    expect(refused.response.status).toBe(503);
    expect(refused.response.body).toMatchObject({ code: "SERVICE_UNAVAILABLE", details: [] });
    expect(held.calls).toHaveLength(1);
    expect(await imports.countDocuments()).toBe(0);
    expect(await rows.countDocuments()).toBe(0);

    await succeed(0, 4);
    const accepted = (await Promise.all(sent)).filter(({ name }) => name !== refused.name);

    expect(accepted.map(({ response }) => response.status)).toEqual([201, 201, 201, 201]);
    for (const { name, response } of accepted) {
      expect(response.body.sample?.[0]?.["description"]).toBe(name);
    }
    expect(held.calls.map((call) => call.name).sort()).toEqual(
      names.filter((name) => name !== refused.name),
    );
    expect(held.mostAtOnce()).toBe(1);
    expect(await imports.countDocuments()).toBe(4);
  });

  it("refuses before the file is checked", async () => {
    const { fill, succeed, send, first, sourceId, held } = await queueApp();
    const { sent } = await fill("sample");

    const response = await send(
      "POST",
      IMPORTS,
      first,
      multipartBody([
        { name: "sourceId", value: sourceId },
        { name: "file", file: Buffer.from("not a workbook") },
      ]),
    );

    expect(response.status).toBe(503);
    expect(held.calls).toHaveLength(1);
    await succeed(0, 4);
    await Promise.all(sent);
  });

  it("counts a refused upload toward the hourly limit", async () => {
    const { fill, succeed, upload } = await queueApp();
    const { sent } = await fill("sample");

    for (let attempt = 6; attempt <= 20; attempt += 1) {
      expect((await upload(`refused-${attempt}`)).status).toBe(503);
    }
    expect((await upload("over-the-limit")).status).toBe(429);
    await succeed(0, 4);
    await Promise.all(sent);
  });

  it.each([
    ["a success", undefined, 201],
    ["a rejected file", new ImportFileError("IMPORT_FILE_UNREADABLE"), 422],
    ["an unexpected error", new Error("synthetic"), 500],
  ])("frees the place after %s", async (_case, error, status) => {
    const { fill, held, succeed } = await queueApp();
    const before = await fill("before");

    for (let index = 0; index < 4; index += 1) {
      const call = await held.call(index);
      if (error) call.fail(error);
      else call.succeed();
    }
    const ended = (await Promise.all(before.sent)).filter((s) => s.name !== before.refused.name);
    expect(ended.map((s) => s.response.status)).toEqual([status, status, status, status]);

    // All four places are free again, and no more than four.
    const after = await fill("after");
    expect(after.refused.response.status).toBe(503);
    await succeed(4, 4);
    const statuses = (await Promise.all(after.sent)).map((s) => s.response.status);
    expect(statuses.sort()).toEqual([201, 201, 201, 201, 503]);
    expect(held.mostAtOnce()).toBe(1);
  });

  it.each([
    ["before the running parse ends", true],
    ["as the running parse ends", false],
  ])("drops a waiting upload whose client disconnects %s", async (_case, seenFirst) => {
    const app = await queueApp();
    const { held, succeed, imports } = app;
    const send = await overSockets(app);
    const running = send("running");
    const runningCall = await held.call(0);
    const others = ["w-1", "w-2", "w-3", "w-4"].map(send);
    const refused = await Promise.race(others.map(async (o) => ({ o, status: await o.status })));
    expect(refused.status).toBe(503);
    const [leaving, ...staying] = others.filter((other) => other !== refused.o);

    leaving?.disconnect();
    if (seenFirst) await leaving?.serverSawClose();
    runningCall.succeed();
    await succeed(1, 2);

    const statuses = await Promise.all([running, ...staying].map((upload) => upload.status));
    expect(statuses).toEqual([201, 201, 201]);
    await leaving?.serverSawClose();
    expect(held.calls.map((call) => call.name)).not.toContain(leaving?.name);
    expect(held.calls).toHaveLength(3);
    expect(await imports.countDocuments()).toBe(3);
  });

  it("frees the waiting place of a client that disconnects", async () => {
    const app = await queueApp();
    const send = await overSockets(app);
    send("running");
    await app.held.call(0);
    const others = ["w-1", "w-2", "w-3", "w-4"].map(send);
    const refused = await Promise.race(others.map(async (o) => ({ o, status: await o.status })));
    const [leaving, ...staying] = others.filter((other) => other !== refused.o);

    leaving?.disconnect();
    await leaving?.serverSawClose();
    const replacement = send("replacement");
    const extra = send("extra");
    const turnedAway = await Promise.race([replacement.status, extra.status]);

    expect(turnedAway).toBe(503);
    await app.succeed(0, 4);
    const statuses = await Promise.all(
      [...staying, replacement, extra].map((upload) => upload.status),
    );
    expect(statuses.sort()).toEqual([201, 201, 201, 503]);
  });

  it("frees the place when the work ends after its client disconnected", async () => {
    const app = await queueApp();
    const send = await overSockets(app);
    const leaving = send("running");
    const call = await app.held.call(0);

    leaving.disconnect();
    await leaving.serverSawClose();
    const next = send("next");
    call.succeed();
    await app.succeed(1, 1);

    expect(await next.status).toBe(201);
    expect(app.held.mostAtOnce()).toBe(1);
  });
});
