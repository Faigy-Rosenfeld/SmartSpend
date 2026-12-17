import type { RouteOptions } from "fastify";
import type { ContractRoute } from "./contract-route.js";
import type { DbAccess } from "./db.js";

export const HEALTH_TIMEOUT_MS = 2000;

export const healthRoutes = (database: DbAccess, contractRoute: ContractRoute): RouteOptions[] => [
  {
    ...contractRoute("getHealth"),
    handler: async () => {
      const db = await database.connect();
      await db.command({ ping: 1 }, { timeoutMS: HEALTH_TIMEOUT_MS });
      return { status: "ok" };
    },
  },
];
