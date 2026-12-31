import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { API_PREFIX } from "../src/api-prefix.js";
import { createContractRoute } from "../src/contract-route.js";
import { ContractError } from "../src/contract.js";
import { createRequestValidation } from "../src/request-validation.js";
import { buildTestApp, lazyClient, TEST_DB_NAME } from "./helpers/app.js";
import { AUTH, useAuthApp } from "./helpers/auth-app.js";
import { contract } from "./helpers/contract.js";

const authApp = useAuthApp();

const NOT_YET_IMPLEMENTED: string[] = [];

interface BoundRoute {
  method: string | string[];
  url: string;
  operationId: string | undefined;
}

const collectRoutes = async (): Promise<BoundRoute[]> => {
  const app = buildTestApp({ mongoClient: lazyClient(), dbName: TEST_DB_NAME });
  const routes: BoundRoute[] = [];
  app.addHook("onRoute", (route) => {
    routes.push({
      method: route.method,
      url: route.url,
      operationId: route.config?.operationId,
    });
  });
  await app.ready();
  await app.close();
  return routes.filter((route) => route.url.startsWith(API_PREFIX));
};

describe("ADR-0024 §5 coverage of the contract", () => {
  it("binds every /api/v1 route to an operationId with the same method and path", async () => {
    const routes = await collectRoutes();

    expect(routes.length).toBeGreaterThanOrEqual(6);
    for (const route of routes) {
      const operation = route.operationId ? contract.operations.get(route.operationId) : undefined;
      expect(
        operation,
        `${String(route.method)} ${route.url} has a contract operationId`,
      ).toBeDefined();
      expect(route.url).toBe(operation?.path.replace(/\{([^}]+)\}/g, ":$1"));
      expect([route.method].flat()).toContain(operation?.method.toUpperCase());
    }
  });

  it("binds no operationId twice", async () => {
    const ids = (await collectRoutes()).map((route) => route.operationId);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("binds all contract operationIds except the NOT_YET_IMPLEMENTED list", async () => {
    const bound = (await collectRoutes()).map((route) => route.operationId).sort();
    const expected = [...contract.operations.keys()]
      .filter((operationId) => !NOT_YET_IMPLEMENTED.includes(operationId))
      .sort();

    expect(bound).toEqual(expected);
    expect(bound).toEqual([
      "cancelImport",
      "commitImport",
      "correctTransactionCategory",
      "createCategory",
      "createImportSource",
      "deleteCategory",
      "deleteTransaction",
      "getDashboard",
      "getHealth",
      "getImport",
      "getMe",
      "listCategories",
      "listImportSources",
      "listImports",
      "listTransactions",
      "login",
      "logout",
      "register",
      "updateCategory",
      "updateMe",
      "uploadImport",
    ]);
    for (const operationId of NOT_YET_IMPLEMENTED) {
      expect(contract.operations.has(operationId)).toBe(true);
    }
  });

  it("has exactly register, login and getHealth as public operations", () => {
    const open = [...contract.operations.values()]
      .filter((operation) => !operation.requiresAuth)
      .map((operation) => operation.operationId)
      .sort();

    expect(open).toEqual(["getHealth", "login", "register"]);
  });
});

describe("ADR-0024 §5 contractRoute", () => {
  const noop = async () => {};
  const route = createContractRoute(contract, createRequestValidation(contract), noop);

  it("takes method, URL without the prefix, schemas and operationId from the contract", () => {
    const register = route("register");
    const getImport = route("getImport");

    expect(register).toMatchObject({
      method: "POST",
      url: "/auth/register",
      config: { operationId: "register" },
    });
    expect(register.schema.body).toEqual({ $ref: "contract#/components/schemas/RegisterRequest" });
    expect(getImport.url).toBe("/imports/:id");
    expect(Object.keys(getImport.schema)).toEqual(expect.arrayContaining(["params", "headers"]));
  });

  it("adds the authentication hook only to operations with bearerAuth", () => {
    expect(route("getMe").onRequest).toBe(noop);
    expect(route("updateMe").onRequest).toBe(noop);
    expect(route("logout").onRequest).toBe(noop);
    expect(route("register").onRequest).toBeUndefined();
    expect(route("login").onRequest).toBeUndefined();
    expect(route("getHealth").onRequest).toBeUndefined();
  });

  it("adds normalization only where the table has an entry", () => {
    expect(route("register").preValidation).toBeTypeOf("function");
    expect(route("getMe").preValidation).toBeUndefined();
  });

  it("throws a ContractError for an unknown operationId", () => {
    expect(() => route("doesNotExist")).toThrow(ContractError);
  });

  it("builds the app routes only through the contract (health is registered by operationId)", () => {
    expect(() =>
      buildApp({ logLevel: "silent", mongoClient: lazyClient(), dbName: TEST_DB_NAME }),
    ).not.toThrow();
  });
});

describe("ADR-0024 §5 authentication runs before the body is parsed or validated", () => {
  it("answers 401 for an invalid JSON body and for an invalid body without a token", async () => {
    const { client } = await authApp();

    const brokenJson = await client.call("PATCH", `${AUTH}/me`, { rawBody: "{not json" });
    const invalid = await client.call("PATCH", `${AUTH}/me`, { body: { email: "x@y.zz" } });
    const empty = await client.call("PATCH", `${AUTH}/me`, { body: {} });

    for (const response of [brokenJson, invalid, empty]) {
      expect(response.status).toBe(401);
      expect(response.body["code"]).toBe("AUTH_UNAUTHENTICATED");
    }
  });

  it("answers 400 for the same invalid body once the token is valid", async () => {
    const { client, register } = await authApp();
    const { body } = await register();

    const broken = await client.call("PATCH", `${AUTH}/me`, {
      token: body.token,
      rawBody: "{not json",
    });

    expect(broken.status).toBe(400);
    expect(broken.body["code"]).toBe("VALIDATION_FAILED");
  });
});
