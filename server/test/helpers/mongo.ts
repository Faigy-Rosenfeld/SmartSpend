import { createServer } from "node:net";
import { MongoMemoryServer } from "mongodb-memory-server";

export const MONGO_VERSION = "7.0.14";

export const startMemoryMongo = (port?: number) =>
  MongoMemoryServer.create({ binary: { version: MONGO_VERSION }, instance: { port } });

export const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
