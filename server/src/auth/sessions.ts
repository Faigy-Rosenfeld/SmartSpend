import { ObjectId } from "mongodb";
import { generateToken, hashToken } from "./tokens.js";
import type { SessionsRepository } from "./sessions-repository.js";
import type { Client, SessionDocument, UserDocument } from "./store.js";
import type { UsersRepository } from "./users-repository.js";

export const IDLE_TIMEOUT_MS = 7 * 24 * 60 * 60 * 1000;
export const ABSOLUTE_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
export const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export type Clock = () => Date;

export interface AuthContext {
  user: UserDocument;
  sessionId: ObjectId;
}

export interface SessionService {
  create(userId: ObjectId, client: Client): Promise<string>;
  authenticate(token: string): Promise<AuthContext | undefined>;
  remove(userId: ObjectId, sessionId: ObjectId): Promise<void>;
}

const expiryFor = (createdAt: Date, lastSeenAt: Date): Date =>
  new Date(
    Math.min(lastSeenAt.getTime() + IDLE_TIMEOUT_MS, createdAt.getTime() + ABSOLUTE_LIFETIME_MS),
  );

const isExpired = (session: SessionDocument, now: Date): boolean => now >= session.expiresAt;

export function createSessionService(
  repositories: { users: UsersRepository; sessions: SessionsRepository },
  clock: Clock,
): SessionService {
  const { users, sessions } = repositories;
  return {
    async create(userId, client) {
      const token = generateToken();
      const now = clock();
      await sessions.insert({
        _id: new ObjectId(),
        tokenHash: hashToken(token),
        userId,
        client,
        createdAt: now,
        lastSeenAt: now,
        expiresAt: expiryFor(now, now),
      });
      return token;
    },

    async authenticate(token) {
      const session = await sessions.findByTokenHash(hashToken(token));
      const now = clock();
      if (!session || isExpired(session, now)) return undefined;
      const user = await users.findById(session.userId);
      if (!user) return undefined;
      if (now.getTime() - session.lastSeenAt.getTime() >= TOUCH_INTERVAL_MS) {
        await sessions.touch(user._id, session._id, {
          lastSeenAt: now,
          expiresAt: expiryFor(session.createdAt, now),
        });
      }
      return { user, sessionId: session._id };
    },

    async remove(userId, sessionId) {
      await sessions.remove(userId, sessionId);
    },
  };
}
