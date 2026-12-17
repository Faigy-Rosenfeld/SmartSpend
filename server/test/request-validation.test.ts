import type { FastifyRequest } from "fastify";
import { describe, expect, it } from "vitest";
import { normalizationHook, NORMALIZERS } from "../src/normalization.js";
import { createContractAjv, buildRequestSchema } from "../src/request-validation.js";
import { getOperation } from "../src/contract.js";
import { API_PREFIX } from "../src/api-prefix.js";
import { buildContractApp } from "./helpers/contract-app.js";
import { at, useContractFiles } from "./helpers/contract-file.js";
import { contract } from "./helpers/contract.js";
import { createClient } from "./helpers/http.js";

const AUTH = `${API_PREFIX}/auth`;

const credentials = (index: number, overrides: Record<string, unknown> = {}) => ({
  email: `user${index}@example.test`,
  password: "SYNTHETIC_PASSWORD",
  client: "android",
  ...overrides,
});

const authApp = async () => {
  const app = buildContractApp({
    register: (request, reply) =>
      reply.code(201).send({ user: { email: (request.body as { email: string }).email } }),
    login: () => ({}),
  });
  await app.ready();
  return { client: createClient(app) };
};

const files = useContractFiles();

const details = (body: unknown) => (body as { details: { field: string; code: string }[] }).details;

describe("ADR-0024 §3 bodies: no coercion, no silent removal, all errors", () => {
  it("rejects a JSON number for a string field instead of coercing it", async () => {
    const { client } = await authApp();

    const response = await client.call("POST", `${AUTH}/register`, {
      body: credentials(1, { password: 1234567890 }),
    });

    expect(response.status).toBe(400);
    expect(details(response.body)).toContainEqual({ field: "password", code: "INVALID_FORMAT" });
  });

  it.each(["register", "login"])(
    "rejects an unknown field on %s and never drops it",
    async (name) => {
      const { client } = await authApp();

      const response = await client.call("POST", `${AUTH}/${name}`, {
        body: { ...credentials(1), role: "admin" },
      });

      expect(response.status).toBe(400);
      expect(details(response.body)).toEqual([{ field: "role", code: "UNKNOWN_FIELD" }]);
    },
  );

  it("reports several problems as several details items", async () => {
    const { client } = await authApp();

    const response = await client.call("POST", `${AUTH}/register`, {
      body: { password: "short", client: "ios", extra: true },
    });

    expect(response.status).toBe(400);
    expect(details(response.body)).toEqual(
      expect.arrayContaining([
        { field: "email", code: "REQUIRED" },
        { field: "password", code: "TOO_SHORT" },
        { field: "client", code: "INVALID_VALUE" },
        { field: "extra", code: "UNKNOWN_FIELD" },
      ]),
    );
    expect(details(response.body)).toHaveLength(4);
  });

  it("answers a body that is not an object with VALIDATION_FAILED and no details", async () => {
    const { client } = await authApp();

    const response = await client.call("POST", `${AUTH}/login`, { rawBody: "[1, 2]" });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", details: [] });
  });

  it("answers a missing body with VALIDATION_FAILED", async () => {
    const { client } = await authApp();

    const response = await client.call("POST", `${AUTH}/login`);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
  });

  it("does not enforce format on request values (validateFormats false)", () => {
    const ajv = createContractAjv(contract, false);

    expect(ajv.validate({ type: "string", format: "date" }, "not-a-date")).toBe(true);
  });
});

describe("ADR-0024 §3 query, path and header values", () => {
  const echo = {
    listTransactions: (request: FastifyRequest) => ({ query: request.query }),
    getImport: (request: FastifyRequest) => ({ params: request.params }),
  };
  const call = (
    app: ReturnType<typeof buildContractApp>,
    url: string,
    headers: Record<string, string> = {},
  ) => app.inject({ method: "GET", url, headers });

  it("coerces a query value to its declared type and applies the default", async () => {
    const app = buildContractApp(echo);
    const given = await call(app, "/api/v1/transactions?limit=10");
    const defaulted = await call(app, "/api/v1/transactions");

    expect(given.json<{ query: unknown }>().query).toEqual({ limit: 10 });
    expect(defaulted.json<{ query: unknown }>().query).toEqual({ limit: 50 });
  });

  it("ignores extra query values and headers", async () => {
    const app = buildContractApp(echo);

    const response = await call(app, "/api/v1/transactions?limit=5&other=x", { "x-extra": "1" });

    expect(response.statusCode).toBe(200);
    expect(response.json<{ query: unknown }>().query).toEqual({ limit: 5, other: "x" });
  });

  it("rejects a query value outside its range or type", async () => {
    const app = buildContractApp(echo);

    const tooSmall = await call(app, "/api/v1/transactions?limit=0");
    const notNumber = await call(app, "/api/v1/transactions?limit=abc");

    expect(tooSmall.statusCode).toBe(400);
    expect(details(tooSmall.json())).toEqual([{ field: "limit", code: "OUT_OF_RANGE" }]);
    expect(details(notNumber.json())).toEqual([{ field: "limit", code: "INVALID_FORMAT" }]);
  });

  it("validates path params from the contract and names headers as the contract writes them", async () => {
    const url = files.write((document) => {
      const parameters = at(document, "components", "parameters");
      at(parameters, "ImportIdPath")["schema"] = { type: "string", pattern: "^[0-9a-f]{24}$" };
      at(parameters, "XAppVersion")["required"] = true;
      at(parameters, "XAppVersion")["schema"] = { type: "string", pattern: "^\\d+\\.\\d+\\.\\d+$" };
    });
    const app = buildContractApp(echo, url);

    const badId = await call(app, "/api/v1/imports/not-an-id", { "x-app-version": "1.0.0" });
    const noHeader = await call(app, `/api/v1/imports/${"a".repeat(24)}`);
    const badHeader = await call(app, `/api/v1/imports/${"a".repeat(24)}`, {
      "x-app-version": "one",
    });
    const fine = await call(app, `/api/v1/imports/${"a".repeat(24)}`, { "x-app-version": "1.0.0" });

    expect(details(badId.json())).toEqual([{ field: "id", code: "INVALID_FORMAT" }]);
    expect(details(noHeader.json())).toEqual([{ field: "X-App-Version", code: "REQUIRED" }]);
    expect(details(badHeader.json())).toEqual([{ field: "X-App-Version", code: "INVALID_FORMAT" }]);
    expect(fine.statusCode).toBe(200);
  });

  it("builds request schemas that name every parameter of the operation", () => {
    const schema = buildRequestSchema(getOperation(contract, "listTransactions"));

    expect(Object.keys(schema)).toEqual(expect.arrayContaining(["querystring", "headers"]));
    expect(schema.body).toBeUndefined();
  });
});

describe("ADR-0024 §3 normalization before validation", () => {
  it("has one table keyed by operationId", () => {
    expect(Object.keys(NORMALIZERS).sort()).toEqual(["login", "register", "updateMe"]);
    expect(Object.keys(NORMALIZERS["register"] ?? {}).sort()).toEqual(["displayName", "email"]);
    expect(Object.keys(NORMALIZERS["login"] ?? {})).toEqual(["email"]);
    expect(Object.keys(NORMALIZERS["updateMe"] ?? {})).toEqual(["displayName"]);
  });

  const run = (operationId: string, body: unknown) => {
    const hook = normalizationHook(operationId);
    const request = { body } as FastifyRequest;
    hook?.call({} as never, request, {} as never, () => {});
    return request.body;
  };

  it("trims and lowercases the email, trims the display name and never touches the password", () => {
    expect(
      run("register", { email: "  A@B.Cd ", password: "  Keep Me  ", displayName: "  N  " }),
    ).toEqual({ email: "a@b.cd", password: "  Keep Me  ", displayName: "N" });
    expect(run("login", { email: " X@Y.zz ", password: " p " })).toEqual({
      email: "x@y.zz",
      password: " p ",
    });
    expect(run("updateMe", { displayName: " Name ", language: "en" })).toEqual({
      displayName: "Name",
      language: "en",
    });
  });

  it("changes only strings", () => {
    expect(run("register", { email: 5, displayName: null })).toEqual({
      email: 5,
      displayName: null,
    });
    expect(run("register", "text")).toBe("text");
    expect(run("register", undefined)).toBeUndefined();
  });

  it("has no hook for operations without normalization", () => {
    expect(normalizationHook("logout")).toBeUndefined();
  });

  it("normalizes before validation: a padded 254-character email passes the length check", async () => {
    const { client } = await authApp();
    const email = `${"a".repeat(249)}@b.cd`;

    const response = await client.call("POST", `${AUTH}/register`, {
      body: credentials(1, { email: `  ${email.toUpperCase()}  ` }),
    });

    expect(email).toHaveLength(254);
    expect(response.status).toBe(201);
    expect((response.body as { user: { email: string } }).user.email).toBe(email);
  });
});
