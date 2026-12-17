import type { ObjectId } from "mongodb";
import type { AuthStore, SessionDocument } from "./store.js";

export interface SessionTouch {
  lastSeenAt: Date;
  expiresAt: Date;
}

export interface SessionsRepository {
  insert(session: SessionDocument): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<SessionDocument | null>;
  touch(userId: ObjectId, sessionId: ObjectId, touch: SessionTouch): Promise<void>;
  remove(userId: ObjectId, sessionId: ObjectId): Promise<void>;
}

export function createSessionsRepository(store: AuthStore): SessionsRepository {
  return {
    async insert(session) {
      const { sessions } = await store.collections();
      await sessions.insertOne(session);
    },

    async findByTokenHash(tokenHash) {
      const { sessions } = await store.collections();
      return sessions.findOne({ tokenHash });
    },

    async touch(userId, sessionId, touch) {
      const { sessions } = await store.collections();
      await sessions.updateOne({ _id: sessionId, userId }, { $set: touch });
    },

    async remove(userId, sessionId) {
      const { sessions } = await store.collections();
      await sessions.deleteOne({ _id: sessionId, userId });
    },
  };
}
