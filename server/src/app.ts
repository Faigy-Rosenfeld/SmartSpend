import Fastify, { type FastifyInstance } from "fastify";
import type { MongoClient } from "mongodb";
import type { Writable } from "node:stream";
import type { LogLevel } from "./config.js";
import { createDbAccess } from "./db.js";
import { frameworkErrorHandler, registerErrorHandlers } from "./errors.js";
import { registerHealth } from "./health.js";
import { buildLoggerOptions } from "./logging.js";

export const API_PREFIX = "/api/v1";

export interface AppOptions {
  logLevel: LogLevel;
  logStream?: Writable;
  mongoClient: MongoClient;
  dbName: string;
}

export function buildApp(options: AppOptions): FastifyInstance {
  const app = Fastify({
    logger: buildLoggerOptions(options.logLevel, options.logStream),
    exposeHeadRoutes: false,
    frameworkErrors: frameworkErrorHandler,
  });
  const database = createDbAccess(options.mongoClient, options.dbName);
  registerErrorHandlers(app);
  app.addHook("onClose", () => database.close());
  app.register(
    (api, _options, done) => {
      registerHealth(api, database);
      done();
    },
    { prefix: API_PREFIX },
  );
  return app;
}
