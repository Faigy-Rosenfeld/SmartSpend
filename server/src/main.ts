import { buildApp } from "./app.js";
import { ConfigError, formatConfigError, loadConfig, type Config } from "./config.js";
import { createMongoClient } from "./db.js";
import { registerShutdown } from "./shutdown.js";

function orExitOnConfigError<T>(build: () => T): T {
  try {
    return build();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(formatConfigError(error));
      process.exit(1);
    }
    throw error;
  }
}

const config: Config = orExitOnConfigError(loadConfig);
const mongoClient = orExitOnConfigError(() => createMongoClient(config.mongodbUri));
const app = buildApp({
  logLevel: config.logLevel,
  mongoClient,
  dbName: config.mongodbDbName,
});
registerShutdown(app);

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error({ errorClass: error instanceof Error ? error.name : "unknown" }, "startup failed");
  process.exit(1);
}
