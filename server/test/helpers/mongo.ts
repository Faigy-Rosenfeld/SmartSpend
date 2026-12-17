import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { MongoClient } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, inject } from "vitest";

declare module "vitest" {
  export interface ProvidedContext {
    mongoUri: string;
  }
}

export const MONGO_VERSION = "7.0.14";

export const MONGO_LAUNCH_TIMEOUT_MS = 60_000;

export const startMemoryMongo = (port?: number) =>
  MongoMemoryServer.create({
    binary: { version: MONGO_VERSION },
    instance: { port, launchTimeout: MONGO_LAUNCH_TIMEOUT_MS },
  });

export const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });

export const uniqueDbName = (prefix: string): string =>
  `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

export function sharedMongo() {
  const uri = inject("mongoUri");
  const names: string[] = [];
  afterAll(async () => {
    const client = new MongoClient(uri);
    await Promise.all(names.splice(0).map((name) => client.db(name).dropDatabase()));
    await client.close();
  });
  return {
    uri,
    database(prefix: string) {
      const name = uniqueDbName(prefix);
      names.push(name);
      return name;
    },
  };
}
