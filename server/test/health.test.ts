import { MongoClient } from "mongodb";
import type { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { API_PREFIX } from "../src/app.js";
import { appRegistry, lazyClient, TEST_DB_NAME } from "./helpers/app.js";
import { validatesAgainst } from "./helpers/contract.js";
import { captureLogs } from "./helpers/log-capture.js";
import { freePort, startForwardingProxy, startMemoryMongo } from "./helpers/mongo.js";

const registry = appRegistry();
let mongo: MongoMemoryServer;

beforeAll(async () => {
  mongo = await startMemoryMongo();
}, 120_000);

afterEach(registry.closeAll);

afterAll(async () => {
  await mongo.stop();
});

const healthyClient = () => new MongoClient(mongo.getUri(), { serverSelectionTimeoutMS: 2000 });

describe("AC-11 health OK", () => {
  it("returns 200 {status: ok} valid against the contract, with no token", async () => {
    const app = await registry.ready({ mongoClient: healthyClient() });

    const response = await request(app.server).get(`${API_PREFIX}/health`);

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(response.body).toEqual({ status: "ok" });
    expect(validatesAgainst("Health", response.body)).toBe(true);
  });

  it("closes the injected MongoClient when the app closes", async () => {
    const client = healthyClient();
    const app = await registry.ready({ mongoClient: client });
    await request(app.server).get(`${API_PREFIX}/health`);

    await app.close();

    await expect(client.db(TEST_DB_NAME).command({ ping: 1 })).rejects.toThrow();
  });

  it("starts without connecting to MongoDB", async () => {
    const app = registry.create({ mongoClient: lazyClient() });
    await expect(app.ready()).resolves.toBeDefined();
  });
});

describe("AC-12 health unavailable", () => {
  it("returns 503 SERVICE_UNAVAILABLE and logs only the error class", async () => {
    const logs = captureLogs();
    const app = await registry.ready({
      logLevel: "info",
      logStream: logs.stream,
      mongoClient: lazyClient(),
    });

    const response = await request(app.server).get(`${API_PREFIX}/health`);

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      code: "SERVICE_UNAVAILABLE",
      message: "Service temporarily unavailable.",
      details: [],
    });
    expect(validatesAgainst("Error", response.body)).toBe(true);
    const failure = logs.entries().find((entry) => entry.msg === "request failed");
    expect(failure).toMatchObject({ errorClass: "MongoServerSelectionError" });
    expect(logs.text()).not.toMatch(/127\.0\.0\.1|ECONNREFUSED|mongodb:\/\//);
    expect(JSON.stringify(response.body)).not.toMatch(/127\.0\.0\.1|ECONNREFUSED|mongodb:\/\//);
  });

  it("returns 503 when the database stops after a successful check", async () => {
    const own = await startMemoryMongo();
    const app = await registry.ready({
      mongoClient: new MongoClient(own.getUri(), { serverSelectionTimeoutMS: 500 }),
    });
    expect((await request(app.server).get(`${API_PREFIX}/health`)).status).toBe(200);

    await own.stop();
    const response = await request(app.server).get(`${API_PREFIX}/health`);

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ code: "SERVICE_UNAVAILABLE", details: [] });
  }, 60_000);
});

describe("AC-12 health recovery", () => {
  it("returns 503 twice while the database is down, then 200 once it is back", async () => {
    const proxy = await startForwardingProxy(await freePort());
    const app = await registry.ready({
      mongoClient: new MongoClient(`mongodb://127.0.0.1:${proxy.port}`, {
        serverSelectionTimeoutMS: 500,
        directConnection: true,
      }),
    });

    expect((await request(app.server).get(`${API_PREFIX}/health`)).status).toBe(503);
    expect((await request(app.server).get(`${API_PREFIX}/health`)).status).toBe(503);

    const restarted = await startMemoryMongo();
    try {
      proxy.forwardTo(Number(new URL(restarted.getUri()).port));
      expect((await request(app.server).get(`${API_PREFIX}/health`)).status).toBe(200);
    } finally {
      await restarted.stop();
      await proxy.close();
    }
  }, 60_000);
});

describe("AC-13 health access rules", () => {
  it("answers 100 consecutive calls with 200", async () => {
    const app = await registry.ready({ mongoClient: healthyClient() });

    for (let call = 0; call < 100; call += 1) {
      const response = await request(app.server).get(`${API_PREFIX}/health`);
      expect(response.status).toBe(200);
    }
  }, 60_000);

  it("gives the same result with or without X-App-Version", async () => {
    const app = await registry.ready({ mongoClient: healthyClient() });

    const without = await request(app.server).get(`${API_PREFIX}/health`);
    const withVersion = await request(app.server)
      .get(`${API_PREFIX}/health`)
      .set("X-App-Version", "0.0.1");

    expect(withVersion.status).toBe(without.status);
    expect(withVersion.body).toEqual(without.body);
  });
});
