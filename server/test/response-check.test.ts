import { afterEach, describe, expect, it } from "vitest";
import { API_PREFIX } from "../src/app.js";
import { appRegistry } from "./helpers/app.js";
import { AUTH, credentials, useAuthApp } from "./helpers/auth-app.js";

const authApp = useAuthApp();
const registry = appRegistry();
afterEach(registry.closeAll);

describe("ADR-0024 §3 responses are checked in tests only", () => {
  it("records a response that does not match the contract schema", async () => {
    const app = registry.create();
    app.get(`${API_PREFIX}/wrong`, { config: { operationId: "getHealth" } }, () => ({
      status: "broken",
    }));
    await app.ready();

    await app.inject({ method: "GET", url: `${API_PREFIX}/wrong` });

    expect(app.responseMismatches).toEqual(["getHealth 200 does not match the contract"]);
    app.responseMismatches.length = 0;
  });

  it("records a status that the contract does not list for the operation", async () => {
    const app = registry.create();
    app.get(`${API_PREFIX}/teapot`, { config: { operationId: "getHealth" } }, (_request, reply) =>
      reply.code(418).send({}),
    );
    await app.ready();

    await app.inject({ method: "GET", url: `${API_PREFIX}/teapot` });

    expect(app.responseMismatches).toEqual(["getHealth 418 is not in the contract"]);
    app.responseMismatches.length = 0;
  });

  it("records a 204 response that carries a body", async () => {
    const app = registry.create();
    app.post(
      `${API_PREFIX}/body-on-204`,
      { config: { operationId: "logout" } },
      (_request, reply) => reply.code(204).send("x"),
    );
    await app.ready();

    await app.inject({ method: "POST", url: `${API_PREFIX}/body-on-204` });

    expect(app.responseMismatches).toEqual(["logout 204 must have no body"]);
    app.responseMismatches.length = 0;
  });

  it("finds no mismatch across register, login, me, update and logout", async () => {
    const { client, register, login } = await authApp();
    const { body } = await register();
    await login();
    await login({ password: "synthetic-wrong-password" });
    await client.call("PATCH", `${AUTH}/me`, { token: body.token, body: { language: "en" } });
    await client.call("PATCH", `${AUTH}/me`, { token: body.token, body: {} });
    await register(credentials(1));
    await client.call("POST", `${AUTH}/logout`, { token: body.token });
    await client.call("GET", `${AUTH}/me`);
  });

  it("has no response schema on any route", async () => {
    const app = registry.create();
    const schemas: unknown[] = [];
    app.addHook("onRoute", (route) => {
      if (route.url.startsWith(API_PREFIX)) schemas.push(route.schema?.response);
    });
    await app.ready();

    expect(schemas.length).toBeGreaterThan(0);
    expect(schemas.every((schema) => schema === undefined)).toBe(true);
  });
});
