import { MongoMemoryServer } from "mongodb-memory-server";

export const MONGO_VERSION = "7.0.14";

export const startMemoryMongo = () =>
  MongoMemoryServer.create({ binary: { version: MONGO_VERSION } });
