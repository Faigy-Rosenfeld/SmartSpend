import type { FastifyInstance } from "fastify";
import type { MongoClient } from "mongodb";

export const HEALTH_TIMEOUT_MS = 2000;

export interface HealthOptions {
  mongoClient: MongoClient;
  dbName: string;
}

export function registerHealth(app: FastifyInstance, options: HealthOptions): void {
  app.get("/health", async () => {
    await options.mongoClient
      .db(options.dbName)
      .command({ ping: 1 }, { timeoutMS: HEALTH_TIMEOUT_MS });
    return { status: "ok" };
  });
}
