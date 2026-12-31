import multipart from "@fastify/multipart";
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
import { createCategorization, type Categorizer } from "./categorization/index.js";
import type { LogLevel } from "./config.js";
import { loadContract } from "./contract.js";
import { createDashboardRepository } from "./dashboard/repository.js";
import { dashboardRoutes } from "./dashboard/routes.js";
import { createDashboardService } from "./dashboard/service.js";
import { createContractRoute } from "./contract-route.js";
import { createDbAccess } from "./db.js";
import { frameworkErrorHandler, registerErrorHandlers } from "./errors.js";
import { healthRoutes } from "./health.js";
import { buildLoggerOptions } from "./logging.js";
import type { FileParser } from "./import/adapter.js";
import { createProcessParser } from "./import/parser-process.js";
import { createImportsRepository } from "./import/repository.js";
import { importRoutes } from "./import/routes.js";
import { createImportService } from "./import/service.js";
import { createSourceService } from "./import/sources.js";
import { createImportStore } from "./import/store.js";
import { MAX_FILE_BYTES } from "./import/upload.js";
import { createTransactionsRepository } from "./transactions/repository.js";
import { transactionRoutes } from "./transactions/routes.js";
import { createTransactionService } from "./transactions/service.js";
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
  categorizer?: Categorizer;
  fileParser?: FileParser;
  /** Entry of the parser process; by default the built file beside this one. */
  parserEntry?: URL;
  importDrainTimeoutMs?: number;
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
    createCategoriesRepository(createCategoriesStore(database, app.log)),
    clock,
  );
  const categorization = createCategorization(database, categories, clock);
  const importStore = createImportStore(database);
  const importsRepository = createImportsRepository(importStore);
  const importSources = createSourceService(importsRepository, clock);
  const parserProcess = createProcessParser(
    options.parserEntry === undefined ? {} : { entry: options.parserEntry },
  );
  const imports = createImportService({
    repository: importsRepository,
    sources: importSources,
    parser: options.fileParser ?? parserProcess.parse,
    categorizer: options.categorizer ?? categorization.categorizer,
    clock,
  });
  const transactions = createTransactionService({
    repository: createTransactionsRepository(importStore),
    categories,
    rules: categorization.rules,
    clock,
    logger: app.log,
  });
  const dashboard = createDashboardService({
    repository: createDashboardRepository(importStore),
    categories,
    clock,
  });
  const routes = [
    ...healthRoutes(database, contractRoute),
    ...authRoutes({ app, service, sessions, contractRoute }),
    ...categoryRoutes({ service: categories, contractRoute }),
    ...transactionRoutes({ service: transactions, contractRoute }),
    ...dashboardRoutes({ service: dashboard, contractRoute }),
    ...importRoutes({
      app,
      sources: importSources,
      imports,
      contractRoute,
      ...(options.importDrainTimeoutMs === undefined
        ? {}
        : { drainMaxMs: options.importDrainTimeoutMs }),
    }),
  ];

  app.setValidatorCompiler(validation.validatorCompiler);
  app.decorateRequest("auth", null);
  registerErrorHandlers(app);
  registerRateLimit(app);
  app.addHook("onClose", () => database.close());
  // Registered after the database's hook, so it runs before it (ADR-0029 §4).
  app.addHook("onClose", () => parserProcess.close());
  app.register(
    (api, _options, done) => {
      const isUpload = (route: (typeof routes)[number]): boolean =>
        route.method === "POST" && route.url === "/imports";
      for (const route of routes.filter((candidate) => !isUpload(candidate))) api.route(route);
      // Only POST /imports reads multipart, so the parser lives in its own context; its file part
      // is limited to 5,000,000 bytes (ADR-0026). Other routes keep rejecting multipart bodies.
      api.register(async (upload) => {
        await upload.register(multipart, { limits: { fileSize: MAX_FILE_BYTES } });
        for (const route of routes.filter(isUpload)) upload.route(route);
      });
      done();
    },
    { prefix: API_PREFIX },
  );
  return app;
}
