import Fastify, { type FastifyInstance } from "fastify";
import type { Writable } from "node:stream";
import type { LogLevel } from "./config.js";
import { buildLoggerOptions } from "./logging.js";

export const API_PREFIX = "/api/v1";

export interface AppOptions {
  logLevel: LogLevel;
  logStream?: Writable;
}

export function buildApp(options: AppOptions): FastifyInstance {
  const app = Fastify({ logger: buildLoggerOptions(options.logLevel, options.logStream) });
  app.register(async () => {}, { prefix: API_PREFIX });
  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ code: "NOT_FOUND", message: "Resource not found.", details: [] }),
  );
  return app;
}
