import type { Collection, ObjectId } from "mongodb";
import type { DbAccess } from "../db.js";

export type Language = "he" | "en";

export type Client = "android" | "web";

export interface UserPreferences {
  language: Language;
}

export interface UserDocument {
  _id: ObjectId;
  email: string;
  passwordHash: string;
  displayName: string | null;
  preferences: UserPreferences;
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionDocument {
  _id: ObjectId;
  tokenHash: string;
  userId: ObjectId;
  client: Client;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
}

export interface AuthCollections {
  users: Collection<UserDocument>;
  sessions: Collection<SessionDocument>;
}

export interface AuthStore {
  collections(): Promise<AuthCollections>;
}

async function openCollections(database: DbAccess): Promise<AuthCollections> {
  const db = await database.connect();
  const users = db.collection<UserDocument>("users");
  const sessions = db.collection<SessionDocument>("sessions");
  await Promise.all([
    users.createIndex({ email: 1 }, { unique: true }),
    sessions.createIndex({ tokenHash: 1 }, { unique: true }),
    sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    sessions.createIndex({ userId: 1 }),
  ]);
  return { users, sessions };
}

export function createAuthStore(database: DbAccess): AuthStore {
  let opened: Promise<AuthCollections> | undefined;
  return {
    collections() {
      opened ??= openCollections(database).catch((error: unknown) => {
        opened = undefined;
        throw error;
      });
      return opened;
    },
  };
}
