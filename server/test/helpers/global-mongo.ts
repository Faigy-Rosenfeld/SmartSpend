import { MongoClient } from "mongodb";
import type { TestProject } from "vitest/node";
import { startMemoryMongo } from "./mongo.js";

const SHUTDOWN_TIMEOUT_MS = 15_000;

const requestShutdown = async (uri: string) => {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: SHUTDOWN_TIMEOUT_MS });
  try {
    await client.db("admin").command({ shutdown: 1, force: true, timeoutSecs: 1 });
  } catch {
    return;
  } finally {
    await client.close(true).catch(() => undefined);
  }
};

export default async function setup(project: TestProject) {
  const mongo = await startMemoryMongo();
  const uri = mongo.getUri();
  project.provide("mongoUri", uri);
  return async () => {
    await requestShutdown(uri);
    await mongo.stop({ doCleanup: true, force: true }).catch((error: unknown) => {
      console.warn(
        "test mongod stop failed:",
        error instanceof Error ? error.message : String(error),
      );
      return false;
    });
  };
}
