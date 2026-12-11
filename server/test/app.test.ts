import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { API_PREFIX } from "../src/app.js";
import { appRegistry } from "./helpers/app.js";
import { captureLogs } from "./helpers/log-capture.js";

const registry = appRegistry();
const create = (options?: Parameters<typeof registry.create>[0]) => registry.create(options);

afterEach(registry.closeAll);

describe("AC-2 app factory", () => {
  it("buildApp does not call listen", async () => {
    const app = create({ logLevel: "silent" });
    app.get(`${API_PREFIX}/ping`, () => ({ ok: true }));
    await app.ready();
    expect(app.server.listening).toBe(false);

    const response = await request(app.server).get(`${API_PREFIX}/ping`);

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(response.body).toEqual({ ok: true });
  });
});

describe("AC-4 request logging", () => {
  it("logs method, URL without query, status and responseTime, and no bodies", async () => {
    const logs = captureLogs();
    const app = create({ logLevel: "info", logStream: logs.stream });
    app.post(`${API_PREFIX}/echo`, () => ({ reply: "SYNTHETIC_RESPONSE_BODY" }));
    await app.ready();

    const response = await request(app.server)
      .post(`${API_PREFIX}/echo?cursor=SYNTHETIC_CURSOR`)
      .send({ note: "SYNTHETIC_REQUEST_BODY" });

    const entries = logs.entries();
    const incoming = entries.find((entry) => entry.msg === "incoming request");
    const completed = entries.find((entry) => entry.msg === "request completed");
    expect(incoming?.req).toEqual({ method: "POST", url: `${API_PREFIX}/echo` });
    expect(completed?.res).toEqual({ statusCode: 200 });
    expect(completed?.responseTime).toEqual(expect.any(Number));
    expect(completed?.reqId).toEqual(expect.any(String));
    expect(logs.text()).not.toContain("SYNTHETIC_CURSOR");
    expect(logs.text()).not.toContain("SYNTHETIC_REQUEST_BODY");
    expect(logs.text()).not.toContain("SYNTHETIC_RESPONSE_BODY");
    expect(Object.keys(response.headers).join(",")).not.toMatch(/request-?id|reqid/i);
  });

  it("does not log the query string of an unknown route", async () => {
    const logs = captureLogs();
    const app = create({ logLevel: "info", logStream: logs.stream });
    await app.ready();

    const response = await request(app.server).get(`${API_PREFIX}/unknown?cursor=SYNTHETIC_CURSOR`);

    expect(response.status).toBe(404);
    expect(response.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(logs.text()).not.toContain("SYNTHETIC_CURSOR");
  });

  it("reduces raw Node request and response objects to method, URL without query and status", async () => {
    const logs = captureLogs();
    const app = create({ logLevel: "info", logStream: logs.stream });
    app.get(`${API_PREFIX}/raw`, (incoming, reply) => {
      incoming.log.info({ req: incoming.raw }, "raw request");
      incoming.log.info({ res: reply.raw }, "raw response");
      return { ok: true };
    });
    await app.ready();

    await request(app.server)
      .get(`${API_PREFIX}/raw?cursor=SYNTHETIC_Q`)
      .set("Authorization", "Bearer SYNTHETIC_T");

    const entries = logs.entries();
    expect(entries.find((entry) => entry.msg === "raw request")?.req).toEqual({
      method: "GET",
      url: `${API_PREFIX}/raw`,
    });
    expect(entries.find((entry) => entry.msg === "raw response")?.res).toEqual({
      statusCode: 200,
    });
    expect(logs.text()).not.toContain("SYNTHETIC_Q");
    expect(logs.text()).not.toContain("SYNTHETIC_T");
  });

  it("passes non-object req and res values through unchanged", async () => {
    const logs = captureLogs();
    const app = create({ logLevel: "info", logStream: logs.stream });
    await app.ready();

    app.log.info({ req: null, res: "SYNTHETIC_STRING" }, "non-objects");

    const entry = logs.entries().find((item) => item.msg === "non-objects");
    expect(entry?.req).toBeNull();
    expect(entry?.res).toBe("SYNTHETIC_STRING");
  });
});
