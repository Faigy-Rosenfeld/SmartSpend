import Fastify, { type FastifyInstance, type onRequestAsyncHookHandler } from "fastify";
import type { MongoClient } from "mongodb";
import type { Writable } from "node:stream";
import { API_PREFIX } from "./api-prefix.js";
import type { LogLevel } from "./config.js";
import { loadContract } from "./contract.js";
import { createContractRoute } from "./contract-route.js";
import { createDbAccess } from "./db.js";
import { AppError, frameworkErrorHandler, registerErrorHandlers } from "./errors.js";
import { healthRoutes } from "./health.js";
import { buildLoggerOptions } from "./logging.js";
import { createRequestValidation } from "./request-validation.js";

export { API_PREFIX };

export interface AppOptions {
  logLevel: LogLevel;
  logStream?: Writable;
  mongoClient: MongoClient;
  dbName: string;
  contractUrl?: URL;
}

const rejectUnauthenticated: onRequestAsyncHookHandler = () =>
  Promise.reject(new AppError({ status: 401, code: "AUTH_UNAUTHENTICATED" }));

export function buildApp(options: AppOptions): FastifyInstance {
  const contract = loadContract(options.contractUrl);
  const validation = createRequestValidation(contract);
  const app = Fastify({
    logger: buildLoggerOptions(options.logLevel, options.logStream),
    exposeHeadRoutes: false,
    frameworkErrors: frameworkErrorHandler,
  });
  const database = createDbAccess(options.mongoClient, options.dbName);
  const contractRoute = createContractRoute(contract, validation, rejectUnauthenticated);
  const routes = healthRoutes(database, contractRoute);

  app.setValidatorCompiler(validation.validatorCompiler);
  registerErrorHandlers(app);
  app.addHook("onClose", () => database.close());
  app.register(
    (api, _options, done) => {
      for (const route of routes) api.route(route);
      done();
    },
    { prefix: API_PREFIX },
  );
  return app;
}
