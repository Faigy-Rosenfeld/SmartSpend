import { MongoClient } from "mongodb";
import { buildApp } from "./app.js";
import { ConfigError, loadConfig, type Config } from "./config.js";
import { HEALTH_TIMEOUT_MS } from "./health.js";
import { registerShutdown } from "./shutdown.js";

function readConfig(): Config {
  try {
    return loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(["Invalid configuration:", ...error.problems.map((p) => `- ${p}`)].join("\n"));
      process.exit(1);
    }
    throw error;
  }
}

const config = readConfig();
const mongoClient = new MongoClient(config.mongodbUri, {
  serverSelectionTimeoutMS: HEALTH_TIMEOUT_MS,
});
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
