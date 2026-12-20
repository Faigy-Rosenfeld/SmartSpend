import { MongoClient } from "mongodb";
import type { MongoMemoryServer } from "mongodb-memory-server";
import type { TestProject } from "vitest/node";
import { startMemoryMongo } from "./mongo.js";

const SHUTDOWN_TIMEOUT_MS = 15_000;
const EXIT_TIMEOUT_MS = 20_000;
const EXIT_POLL_MS = 50;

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

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

const waitForExit = async (pid: number) => {
  const deadline = Date.now() + EXIT_TIMEOUT_MS;
  while (isAlive(pid) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, EXIT_POLL_MS));
  }
  return !isAlive(pid);
};

const releaseExitedProcess = async (mongo: MongoMemoryServer) => {
  const instance = mongo.instanceInfo?.instance;
  const pid = instance?.mongodProcess?.pid;
  if (instance && pid !== undefined && (await waitForExit(pid))) {
    instance.mongodProcess = undefined;
  }
};

export default async function setup(project: TestProject) {
  const mongo = await startMemoryMongo();
  const uri = mongo.getUri();
  project.provide("mongoUri", uri);
  return async () => {
    await requestShutdown(uri);
    await releaseExitedProcess(mongo);
    await mongo.stop({ doCleanup: true, force: true }).catch((error: unknown) => {
      console.warn(
        "test mongod stop failed:",
        error instanceof Error ? error.message : String(error),
      );
      return false;
    });
  };
}
