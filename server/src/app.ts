import Fastify, { type FastifyInstance } from "fastify";
import type { MongoClient } from "mongodb";
import type { Writable } from "node:stream";
import { API_PREFIX } from "./api-prefix.js";
import { createAuthenticate } from "./auth/authenticate.js";
import { createAuthService } from "./auth/service.js";
import { authRoutes } from "./auth/routes.js";
import { createPasswordService, type PasswordService } from "./auth/passwords.js";
import { createSessionService, type Clock } from "./auth/sessions.js";
import { createSessionsRepository } from "./auth/sessions-repository.js";
import { createAuthStore } from "./auth/store.js";
import { createUsersRepository } from "./auth/users-repository.js";
import { createCategoriesRepository } from "./categories/repository.js";
import { categoryRoutes } from "./categories/routes.js";
import { createCategoryService } from "./categories/service.js";
import { createCategoriesStore } from "./categories/store.js";
import type { LogLevel } from "./config.js";
import { loadContract } from "./contract.js";
import { createContractRoute } from "./contract-route.js";
import { createDbAccess } from "./db.js";
import { frameworkErrorHandler, registerErrorHandlers } from "./errors.js";
import { healthRoutes } from "./health.js";
import { buildLoggerOptions } from "./logging.js";
import { registerRateLimit } from "./rate-limit.js";
import { createRequestValidation } from "./request-validation.js";

export { API_PREFIX };

export interface AppOptions {
  logLevel: LogLevel;
  logStream?: Writable;
  mongoClient: MongoClient;
  dbName: string;
  contractUrl?: URL;
  clock?: Clock;
  passwords?: PasswordService;
}

export function buildApp(options: AppOptions): FastifyInstance {
  const contract = loadContract(options.contractUrl);
  const validation = createRequestValidation(contract);
  const clock = options.clock ?? (() => new Date());
  const app = Fastify({
    logger: buildLoggerOptions(options.logLevel, options.logStream),
    exposeHeadRoutes: false,
    frameworkErrors: frameworkErrorHandler,
  });
  const database = createDbAccess(options.mongoClient, options.dbName);
  const store = createAuthStore(database);
  const users = createUsersRepository(store);
  const sessions = createSessionService(
    { users, sessions: createSessionsRepository(store) },
    clock,
  );
  const contractRoute = createContractRoute(contract, validation, createAuthenticate(sessions));
  const service = createAuthService({
    users,
    sessions,
    passwords: options.passwords ?? createPasswordService(),
    clock,
  });
  const categories = createCategoryService(
    createCategoriesRepository(createCategoriesStore(database)),
    clock,
  );
  const routes = [
    ...healthRoutes(database, contractRoute),
    ...authRoutes({ app, service, sessions, contractRoute }),
    ...categoryRoutes({ service: categories, contractRoute }),
  ];

  app.setValidatorCompiler(validation.validatorCompiler);
  app.decorateRequest("auth", null);
  registerErrorHandlers(app);
  registerRateLimit(app);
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
