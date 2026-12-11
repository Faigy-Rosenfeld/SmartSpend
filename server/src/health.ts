import type { FastifyInstance } from "fastify";
import type { DbAccess } from "./db.js";

export const HEALTH_TIMEOUT_MS = 2000;

export function registerHealth(app: FastifyInstance, database: DbAccess): void {
  app.get("/health", async () => {
    const db = await database.connect();
    await db.command({ ping: 1 }, { timeoutMS: HEALTH_TIMEOUT_MS });
    return { status: "ok" };
  });
}
