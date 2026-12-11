import type { MongoClient } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { ConfigError, formatConfigError } from "../src/config.js";
import { createDbAccess, createMongoClient } from "../src/db.js";

const BAD_URI = "mongodb://SYNUSER:SYNPASS:X@synthetic-host";

describe("AC-3 MongoClient construction", () => {
  it("reports an unparsable MONGODB_URI without the value or the driver message", () => {
    let caught: unknown;
    try {
      createMongoClient(BAD_URI);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ConfigError);
    const output = formatConfigError(caught as ConfigError);
    expect(output).toBe(
      "Invalid configuration:\n- MONGODB_URI must be a valid MongoDB connection string",
    );
    expect(output).not.toMatch(/SYNUSER|SYNPASS|synthetic-host/);
    expect((caught as ConfigError).message).not.toMatch(/SYNUSER|SYNPASS|synthetic-host/);
  });

  it("builds a client for a valid URI", () => {
    expect(createMongoClient("mongodb://synthetic-host:27017")).toBeDefined();
  });
});

describe("AC-12 db access", () => {
  const fakeClient = () => {
    const client = {
      connect: vi.fn(() => Promise.resolve(client)),
      close: vi.fn(() => Promise.resolve()),
      db: vi.fn(() => ({})),
    };
    return client;
  };

  it("connects before each operation", async () => {
    const client = fakeClient();
    const access = createDbAccess(client as unknown as MongoClient, "synthetic");
    await access.connect();
    await access.connect();
    expect(client.connect).toHaveBeenCalledTimes(2);
  });

  it("does not reconnect after close", async () => {
    const client = fakeClient();
    const access = createDbAccess(client as unknown as MongoClient, "synthetic");
    await access.close();
    await access.connect();
    expect(client.close).toHaveBeenCalledTimes(1);
    expect(client.connect).not.toHaveBeenCalled();
  });
});
