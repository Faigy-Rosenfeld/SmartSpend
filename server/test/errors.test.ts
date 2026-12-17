import { Ajv } from "ajv";
import {
  MongoClientClosedError,
  MongoNetworkError,
  MongoNotConnectedError,
  MongoOperationTimeoutError,
  MongoServerSelectionError,
  MongoTopologyClosedError,
} from "mongodb";
import net from "node:net";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { API_PREFIX } from "../src/app.js";
import { AppError } from "../src/errors.js";
import { appRegistry } from "./helpers/app.js";
import { validatesAgainst } from "./helpers/contract.js";
import { captureLogs } from "./helpers/log-capture.js";

const registry = appRegistry();
afterEach(registry.closeAll);

const SECRET = "SYNTHETIC_SECRET_VALUE";

const bodySchema = {
  type: "object",
  additionalProperties: false,
  required: ["name"],
  properties: {
    name: { type: "string", minLength: 2, maxLength: 5 },
    age: { type: "integer", minimum: 1, maximum: 9 },
    kind: { enum: ["a", "b"] },
    nested: { type: "object", properties: { flag: { type: "boolean" } } },
  },
};

const ajv = new Ajv({ allErrors: true });
const strictValidator = ({ schema }: { schema: unknown }) => {
  const validate = ajv.compile(schema as object);
  return (data: unknown) =>
    validate(data) ? { value: data } : { error: validate.errors as never };
};

const appWithRoutes = async (logStream?: ReturnType<typeof captureLogs>["stream"]) => {
  const app = registry.create(logStream ? { logLevel: "info", logStream } : {});
  app.post(
    `${API_PREFIX}/test/validate`,
    { schema: { body: bodySchema }, validatorCompiler: strictValidator },
    () => ({ ok: true }),
  );
  app.get(`${API_PREFIX}/test/crash`, () => {
    throw new Error(SECRET);
  });
  app.get(`${API_PREFIX}/test/rate-limited`, () => {
    throw new AppError({ status: 429, code: "RATE_LIMITED", retryAfter: 30 });
  });
  app.get(`${API_PREFIX}/test/throw-null`, () => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error
    throw null;
  });
  app.get(`${API_PREFIX}/test/multiline`, () => {
    throw new Error("first line\n    at SYN_FAKE_FRAME (nowhere:1:1)");
  });
  await app.ready();
  return app;
};

const sendHeadersOnly = (port: number, head: string) =>
  new Promise<string>((resolve, reject) => {
    let received = "";
    const socket = net.connect(port, "127.0.0.1", () => socket.write(head));
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => (received += chunk));
    socket.on("error", reject);
    socket.on("close", () => resolve(received));
  });

const expectEnvelope = (
  response: request.Response,
  status: number,
  code: string,
  details: unknown[] = [],
) => {
  expect(response.status).toBe(status);
  expect(Object.keys(response.body as object).sort()).toEqual(["code", "details", "message"]);
  expect(response.body).toMatchObject({ code, details });
  expect(validatesAgainst("Error", response.body)).toBe(true);
};

describe("AC-8 not found", () => {
  it("returns the NOT_FOUND envelope for an unknown route", async () => {
    const app = await appWithRoutes();
    expectEnvelope(await request(app.server).get(`${API_PREFIX}/nothing-here`), 404, "NOT_FOUND");
  });

  it("returns the NOT_FOUND envelope for HEAD on a GET-only route", async () => {
    const app = await appWithRoutes();
    expect((await request(app.server).head(`${API_PREFIX}/health`)).status).toBe(404);
  });

  it("returns the NOT_FOUND envelope for a wrong method on an existing path", async () => {
    const app = await appWithRoutes();
    expectEnvelope(await request(app.server).delete(`${API_PREFIX}/health`), 404, "NOT_FOUND");
  });
});

describe("AC-7 error envelope mapping", () => {
  it.each([
    ["required", {}, { field: "name", code: "REQUIRED" }],
    ["additionalProperties", { name: "ab", extra: 1 }, { field: "extra", code: "UNKNOWN_FIELD" }],
    ["minLength", { name: "a" }, { field: "name", code: "TOO_SHORT" }],
    ["maxLength", { name: "abcdef" }, { field: "name", code: "TOO_LONG" }],
    ["minimum", { name: "ab", age: 0 }, { field: "age", code: "OUT_OF_RANGE" }],
    ["maximum", { name: "ab", age: 10 }, { field: "age", code: "OUT_OF_RANGE" }],
    ["enum", { name: "ab", kind: "z" }, { field: "kind", code: "INVALID_VALUE" }],
    ["type", { name: "ab", age: "x" }, { field: "age", code: "INVALID_FORMAT" }],
    [
      "nested type",
      { name: "ab", nested: { flag: 1 } },
      { field: "nested.flag", code: "INVALID_FORMAT" },
    ],
  ])("maps a %s violation to 400 VALIDATION_FAILED", async (_name, payload, detail) => {
    const app = await appWithRoutes();
    const response = await request(app.server).post(`${API_PREFIX}/test/validate`).send(payload);
    expectEnvelope(response, 400, "VALIDATION_FAILED", [detail]);
  });

  it("maps malformed JSON to 400 VALIDATION_FAILED with no details", async () => {
    const app = await appWithRoutes();
    const response = await request(app.server)
      .post(`${API_PREFIX}/test/validate`)
      .set("Content-Type", "application/json")
      .send('{"name": ');
    expectEnvelope(response, 400, "VALIDATION_FAILED");
  });

  it("maps an empty JSON body to 400 VALIDATION_FAILED with no details", async () => {
    const app = await appWithRoutes();
    const response = await request(app.server)
      .post(`${API_PREFIX}/test/validate`)
      .set("Content-Type", "application/json")
      .send("");
    expectEnvelope(response, 400, "VALIDATION_FAILED");
  });

  it("maps an unsupported Content-Type to 400 with a Content-Type detail", async () => {
    const app = await appWithRoutes();
    const response = await request(app.server)
      .post(`${API_PREFIX}/test/validate`)
      .set("Content-Type", "application/xml")
      .send("<synthetic/>");
    expectEnvelope(response, 400, "VALIDATION_FAILED", [
      { field: "Content-Type", code: "INVALID_VALUE" },
    ]);
  });

  it("maps a body over 1 MiB to 400 VALIDATION_FAILED with no details", async () => {
    const app = await appWithRoutes();
    const port = Number(new URL(await app.listen({ port: 0, host: "127.0.0.1" })).port);
    const raw = await sendHeadersOnly(
      port,
      `POST ${API_PREFIX}/test/validate HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: ${1024 * 1024 + 2}\r\n\r\n{"`,
    );
    const [head = "", payload = ""] = raw.split("\r\n\r\n");
    expect(head.split("\r\n")[0]).toBe("HTTP/1.1 400 Bad Request");
    expect(head.toLowerCase()).toContain("\r\nconnection: close");
    const body: unknown = JSON.parse(payload);
    expect(Object.keys(body as object).sort()).toEqual(["code", "details", "message"]);
    expect(body).toMatchObject({ code: "VALIDATION_FAILED", details: [] });
    expect(validatesAgainst("Error", body)).toBe(true);
  });

  it("maps a malformed URL to 400 VALIDATION_FAILED without echoing the path", async () => {
    const app = await appWithRoutes();
    const response = await request(app.server).get(`${API_PREFIX}/%zz`);
    expectEnvelope(response, 400, "VALIDATION_FAILED");
    expect(JSON.stringify(response.body)).not.toContain("%zz");
  });

  it.each([
    ["MongoServerSelectionError", () => new MongoServerSelectionError(SECRET, new Map() as never)],
    ["MongoNetworkError", () => new MongoNetworkError(SECRET)],
    ["MongoNotConnectedError", () => new MongoNotConnectedError(SECRET)],
    ["MongoOperationTimeoutError", () => new MongoOperationTimeoutError(SECRET)],
    ["MongoTopologyClosedError", () => new MongoTopologyClosedError(SECRET)],
    ["MongoClientClosedError", () => new MongoClientClosedError()],
  ])("maps %s from a handler to 503 SERVICE_UNAVAILABLE", async (_name, makeError) => {
    const app = registry.create();
    app.get(`${API_PREFIX}/test/db-down`, () => {
      throw makeError();
    });
    await app.ready();
    const response = await request(app.server).get(`${API_PREFIX}/test/db-down`);
    expectEnvelope(response, 503, "SERVICE_UNAVAILABLE");
    expect(JSON.stringify(response.body)).not.toContain(SECRET);
  });
});

describe("AC-9 unexpected error", () => {
  it("returns 500 INTERNAL_ERROR without the message and logs only class, code and frames", async () => {
    const logs = captureLogs();
    const app = await appWithRoutes(logs.stream);

    const response = await request(app.server).get(`${API_PREFIX}/test/crash?cursor=SYNTHETIC_Q`);

    expectEnvelope(response, 500, "INTERNAL_ERROR");
    expect(JSON.stringify(response.body)).not.toContain(SECRET);
    expect(logs.text()).not.toContain(SECRET);
    expect(logs.text()).not.toContain("SYNTHETIC_Q");
    const entry = logs.entries().find((item) => item.msg === "request failed");
    expect(entry).toMatchObject({ errorClass: "Error" });
    expect((entry?.frames as string[]).length).toBeGreaterThan(0);
    expect(entry).not.toHaveProperty("err");
  });
});

describe("AC-9 non-Error and multi-line errors", () => {
  it("returns 500 INTERNAL_ERROR for a thrown null and logs errorClass unknown with no frames", async () => {
    const logs = captureLogs();
    const app = await appWithRoutes(logs.stream);

    const response = await request(app.server).get(`${API_PREFIX}/test/throw-null`);

    expectEnvelope(response, 500, "INTERNAL_ERROR");
    const entry = logs.entries().find((item) => item.msg === "request failed");
    expect(entry).toMatchObject({ errorClass: "unknown", frames: [] });
  });

  it("does not log frame-like lines from the error message", async () => {
    const logs = captureLogs();
    const app = await appWithRoutes(logs.stream);

    await request(app.server).get(`${API_PREFIX}/test/multiline`);

    expect(logs.text()).not.toContain("SYN_FAKE_FRAME");
  });
});

describe("AC-10 Retry-After", () => {
  it("returns 429 RATE_LIMITED with an integer Retry-After header", async () => {
    const app = await appWithRoutes();
    const response = await request(app.server).get(`${API_PREFIX}/test/rate-limited`);
    expectEnvelope(response, 429, "RATE_LIMITED");
    expect(response.headers["retry-after"]).toBe("30");
  });
});
