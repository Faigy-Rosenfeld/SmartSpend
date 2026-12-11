import { MongoClient } from "mongodb";
import { buildApp, type AppOptions } from "../../src/app.js";

export const TEST_DB_NAME = "smartspend_test";
export const UNREACHABLE_URI = "mongodb://127.0.0.1:1";

export const lazyClient = (uri: string = UNREACHABLE_URI, timeoutMs = 300): MongoClient =>
  new MongoClient(uri, { serverSelectionTimeoutMS: timeoutMs });

export type TestAppOptions = Partial<AppOptions>;

export const buildTestApp = (options: TestAppOptions = {}) =>
  buildApp({
    logLevel: "silent",
    mongoClient: lazyClient(),
    dbName: TEST_DB_NAME,
    ...options,
  });

export function appRegistry() {
  const apps: ReturnType<typeof buildApp>[] = [];
  return {
    create(options: TestAppOptions = {}) {
      const app = buildTestApp(options);
      apps.push(app);
      return app;
    },
    async ready(options: TestAppOptions = {}) {
      const app = this.create(options);
      await app.ready();
      return app;
    },
    closeAll: () => Promise.all(apps.splice(0).map((app) => app.close())),
  };
}
