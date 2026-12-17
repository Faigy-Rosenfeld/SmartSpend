import type { TestProject } from "vitest/node";
import { startMemoryMongo } from "./mongo.js";

export default async function setup(project: TestProject) {
  const mongo = await startMemoryMongo();
  project.provide("mongoUri", mongo.getUri());
  return async () => {
    await mongo.stop();
  };
}
