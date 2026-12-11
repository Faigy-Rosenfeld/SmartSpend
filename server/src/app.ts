import Fastify, { type FastifyInstance } from "fastify";
import type { MongoClient } from "mongodb";
import type { Writable } from "node:stream";
import type { LogLevel } from "./config.js";
import { registerErrorHandlers } from "./errors.js";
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
  const app = Fastify({ logger: buildLoggerOptions(options.logLevel, options.logStream) });
  registerErrorHandlers(app);
  app.addHook("onClose", async () => {
    await options.mongoClient.close();
  });
  app.register(
    (api, _options, done) => {
      registerHealth(api, options);
      done();
    },
    { prefix: API_PREFIX },
  );
  return app;
}
