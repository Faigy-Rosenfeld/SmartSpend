import { MongoClient, type Db } from "mongodb";
import { ConfigError } from "./config.js";

export const SERVER_SELECTION_TIMEOUT_MS = 2000;

export interface DbAccess {
  connect(): Promise<Db>;
  close(): Promise<void>;
}

export function createMongoClient(uri: string): MongoClient {
  try {
    return new MongoClient(uri, { serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS });
  } catch {
    throw new ConfigError(["MONGODB_URI must be a valid MongoDB connection string"]);
  }
}

export function createDbAccess(client: MongoClient, dbName: string): DbAccess {
  let closing = false;
  return {
    async connect() {
      if (!closing) await client.connect();
      return client.db(dbName);
    },
    async close() {
      closing = true;
      await client.close();
    },
  };
}
