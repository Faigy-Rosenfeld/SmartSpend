// AC-02.11 size limit: 5,000,000 bytes on POST /imports only (ADR-0026 Decisions 1-5 and 7).
import { request as httpRequest } from "node:http";
import { connect } from "node:net";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { API_PREFIX } from "../../src/app.js";
import {
  DRAIN_MAX_BYTES,
  DRAIN_MAX_MS,
  MAX_FILE_BYTES,
  MAX_REQUEST_BYTES,
} from "../../src/import/upload.js";
import { validatesAgainst } from "../helpers/contract.js";
import {
  fixtureBytes,
  multipartBody,
  SOURCES,
  useImportsApp,
  type ImportsHarness,
} from "./helpers.js";

const setup = useImportsApp();

interface Raw {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

async function listen(harness: ImportsHarness): Promise<number> {
  return Number(new URL(await harness.app.listen({ port: 0, host: "127.0.0.1" })).port);
}

// A real socket: the whole body is written, then the reply is read (the client of ADR-0025's race).
function post(port: number, token: string, body: Buffer, contentType: string): Promise<Raw> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        host: "127.0.0.1",
        port,
        method: "POST",
        path: `${API_PREFIX}/imports`,
        agent: false,
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": contentType,
          "content-length": body.length,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString(),
          }),
        );
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

// Headers announce a body of `declared` bytes, but only `sent` is written; then the reply is read.
function postHeadersOnly(
  port: number,
  token: string,
  declared: number,
  sent: Buffer,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1");
    const chunks: Buffer[] = [];
    socket.on("data", (chunk: Buffer) => chunks.push(chunk));
    socket.on("error", reject);
    socket.on("close", () => resolve(Buffer.concat(chunks).toString()));
    socket.write(
      `POST ${API_PREFIX}/imports HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer ${token}\r\n` +
        `Content-Type: multipart/form-data; boundary=x\r\nContent-Length: ${declared}\r\n\r\n`,
    );
    socket.write(sent);
  });
}

const upload = (sourceId: string, file: Buffer, extra: { name: string; value: string }[] = []) =>
  multipartBody([{ name: "sourceId", value: sourceId }, ...extra, { name: "file", file }]);

const expectTooLarge = (response: Raw) => {
  expect(response.status).toBe(413);
  expect(String(response.headers["connection"]).toLowerCase()).toBe("close");
  const body: unknown = JSON.parse(response.body);
  expect(body).toEqual({
    code: "IMPORT_FILE_TOO_LARGE",
    message: "File is larger than 5 MB (5,000,000 bytes)",
    details: [],
  });
  expect(validatesAgainst("Error", body)).toBe(true);
};

describe("ADR-0026 values", () => {
  it("states 5,000,000 bytes, a 65,536-byte framing allowance and the drain caps", () => {
    expect(MAX_FILE_BYTES).toBe(5_000_000);
    expect(MAX_REQUEST_BYTES).toBe(5_000_000 + 65_536);
    expect(DRAIN_MAX_BYTES).toBe(10_000_000);
    expect(DRAIN_MAX_MS).toBe(10_000);
  });

  it("writes 5 MB (5,000,000 bytes) in the contract's upload text", () => {
    const text = readFileSync(new URL("../../../api/openapi.yaml", import.meta.url), "utf8");
    expect(text.match(/5 MB \(5,000,000 bytes\)/g)).toHaveLength(4);
    expect(text).not.toMatch(/5 MB(?! \(5,000,000)/);
  });
});

describe("AC-02.11 / ADR-0026 item 7 over a real socket", () => {
  it("(a) a body with a 5,000,001-byte file gets the 413 envelope, not a reset, and nothing is stored", async () => {
    const harness = await setup();
    const { first, createSource, imports, rows } = harness;
    const sourceId = await createSource(first);
    const port = await listen(harness);
    const body = upload(sourceId, Buffer.alloc(MAX_FILE_BYTES + 1));

    for (let attempt = 0; attempt < 2; attempt++) {
      expectTooLarge(await post(port, first.token, body.payload, body.contentType));
    }

    expect(await imports.countDocuments()).toBe(0);
    expect(await rows.countDocuments()).toBe(0);
  }, 60_000);

  it("(a) a request over the whole-request cap but past the file limit also gets the envelope", async () => {
    const harness = await setup();
    const { first, createSource } = harness;
    const port = await listen(harness);
    const body = upload(await createSource(first), Buffer.alloc(MAX_FILE_BYTES + 100_000));
    expectTooLarge(await post(port, first.token, body.payload, body.contentType));
  }, 60_000);

  it("(b) headers with a Content-Length over the cap and a few body bytes get the 413 envelope", async () => {
    const harness = await setup({ importDrainTimeoutMs: 300 });
    const { first } = harness;
    const port = await listen(harness);

    const raw = await postHeadersOnly(
      port,
      first.token,
      MAX_REQUEST_BYTES + 1,
      Buffer.from("--x\r\n"),
    );

    const [head = "", payload = ""] = raw.split("\r\n\r\n");
    expect(head.split("\r\n")[0]).toBe("HTTP/1.1 413 Payload Too Large");
    expect(head.toLowerCase()).toContain("\r\nconnection: close");
    expect(JSON.parse(payload)).toMatchObject({ code: "IMPORT_FILE_TOO_LARGE", details: [] });
  }, 30_000);

  it("(c) a 5,000,000-byte file is not rejected for size", async () => {
    const harness = await setup();
    const { first, createSource, imports } = harness;
    const sourceId = await createSource(first);
    const port = await listen(harness);
    const body = upload(sourceId, Buffer.alloc(MAX_FILE_BYTES));

    const response = await post(port, first.token, body.payload, body.contentType);

    expect(response.status).toBe(422);
    expect(JSON.parse(response.body)).toMatchObject({ code: "IMPORT_UNSUPPORTED_TEMPLATE" });
    expect(await imports.countDocuments()).toBe(0);
  }, 60_000);

  it("past the 10,000,000-byte drain cap the server answers at once instead of waiting 10 seconds", async () => {
    const harness = await setup();
    const { first } = harness;
    const port = await listen(harness);
    const started = Date.now();

    const raw = await new Promise<string>((resolve) => {
      const socket = connect(port, "127.0.0.1");
      const chunks: Buffer[] = [];
      socket.on("data", (chunk: Buffer) => chunks.push(chunk));
      socket.on("error", () => undefined);
      socket.on("close", () => resolve(Buffer.concat(chunks).toString()));
      socket.write(
        `POST ${API_PREFIX}/imports HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer ${first.token}\r\n` +
          `Content-Type: multipart/form-data; boundary=x\r\nContent-Length: 40000000\r\n\r\n`,
      );
      const chunk = Buffer.alloc(1_000_000, 0x61);
      let sent = 0;
      const pump = (): void => {
        while (sent < 30 && socket.writable) {
          sent += 1;
          if (!socket.write(chunk)) return void socket.once("drain", pump);
        }
        socket.end();
      };
      pump();
    });

    expect(Date.now() - started).toBeLessThan(DRAIN_MAX_MS - 2000);
    if (raw !== "") expect(raw.split("\r\n")[0]).toBe("HTTP/1.1 413 Payload Too Large");
  }, 30_000);
});

describe("AC-02.11 size limit through the router", () => {
  it("accepts exactly 5,000,000 bytes and rejects 5,000,001 (inject)", async () => {
    const { first, createSource, send } = await setup();
    const sourceId = await createSource(first);
    const exact = await send(
      "POST",
      `${API_PREFIX}/imports`,
      first,
      upload(sourceId, Buffer.alloc(MAX_FILE_BYTES)),
    );
    expect(exact.status).toBe(422);
    const over = await send(
      "POST",
      `${API_PREFIX}/imports`,
      first,
      upload(sourceId, Buffer.alloc(MAX_FILE_BYTES + 1)),
    );
    expect(over.status).toBe(413);
    expect(over.body).toMatchObject({ code: "IMPORT_FILE_TOO_LARGE", details: [] });
    expect(String(over.headers["connection"]).toLowerCase()).toBe("close");
  }, 60_000);

  it("rejects a request over the cap even when the file part is under 5,000,000 bytes", async () => {
    const { first, createSource, send, imports } = await setup();
    const sourceId = await createSource(first);
    const body = upload(sourceId, fixtureBytes("normal-month"), [
      { name: "note", value: "x".repeat(MAX_REQUEST_BYTES) },
    ]);
    const response = await send("POST", `${API_PREFIX}/imports`, first, body);
    expect(response.status).toBe(413);
    expect(await imports.countDocuments()).toBe(0);
  }, 60_000);

  it("reads and discards a body of 12,000,000 bytes and still answers 413", async () => {
    const { first, createSource, send } = await setup();
    const sourceId = await createSource(first);
    const response = await send(
      "POST",
      `${API_PREFIX}/imports`,
      first,
      upload(sourceId, Buffer.alloc(12_000_000)),
    );
    expect(response.status).toBe(413);
  }, 60_000);

  it("checks the size after authentication and rate limiting: 401 wins over 413", async () => {
    const { send, createSource, first } = await setup();
    const sourceId = await createSource(first);
    const response = await send(
      "POST",
      `${API_PREFIX}/imports`,
      undefined,
      upload(sourceId, Buffer.alloc(MAX_FILE_BYTES + 1)),
    );
    expect(response.status).toBe(401);
  }, 60_000);

  it("checks the size before the source: 413 wins over 404 IMPORT_SOURCE_NOT_FOUND", async () => {
    const { send, first } = await setup();
    const response = await send(
      "POST",
      `${API_PREFIX}/imports`,
      first,
      upload("0".repeat(24), Buffer.alloc(MAX_FILE_BYTES + 1)),
    );
    expect(response.status).toBe(413);
  }, 60_000);

  it("keeps the 1 MiB bodyLimit and 400 VALIDATION_FAILED on every other route", async () => {
    const { client, first } = await setup();
    const big = JSON.stringify({ name: "x".repeat(1024 * 1024) });
    const response = await client.call("POST", SOURCES, { token: first.token, rawBody: big });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
  });
});
