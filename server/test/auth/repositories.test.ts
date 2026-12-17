import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { createDbAccess } from "../../src/db.js";
import { createSessionsRepository } from "../../src/auth/sessions-repository.js";
import { createAuthStore, type SessionDocument } from "../../src/auth/store.js";
import { useAuthApp } from "../helpers/auth-app.js";

const authApp = useAuthApp();

const START = new Date("2030-01-01T00:00:00.000Z");
const LATER = new Date("2030-01-02T00:00:00.000Z");

const sessionFor = (userId: ObjectId): SessionDocument => ({
  _id: new ObjectId(),
  tokenHash: new ObjectId().toHexString(),
  userId,
  client: "android",
  createdAt: START,
  lastSeenAt: START,
  expiresAt: new Date(START.getTime() + 1000),
});

describe("AC-09.3 session queries are scoped by userId", () => {
  it("touch and remove with another user's userId change nothing", async () => {
    const { mongoClient, dbName } = await authApp();
    const repository = createSessionsRepository(
      createAuthStore(createDbAccess(mongoClient, dbName)),
    );
    const owner = new ObjectId();
    const other = new ObjectId();
    const session = sessionFor(owner);
    await repository.insert(session);

    await repository.touch(other, session._id, { lastSeenAt: LATER, expiresAt: LATER });
    await repository.remove(other, session._id);

    expect(await repository.findByTokenHash(session.tokenHash)).toEqual(session);
  });

  it("touch and remove with the owner's userId update and delete the session", async () => {
    const { mongoClient, dbName } = await authApp();
    const repository = createSessionsRepository(
      createAuthStore(createDbAccess(mongoClient, dbName)),
    );
    const owner = new ObjectId();
    const session = sessionFor(owner);
    await repository.insert(session);

    await repository.touch(owner, session._id, { lastSeenAt: LATER, expiresAt: LATER });
    expect((await repository.findByTokenHash(session.tokenHash))?.lastSeenAt).toEqual(LATER);
    await repository.remove(owner, session._id);

    expect(await repository.findByTokenHash(session.tokenHash)).toBeNull();
  });
});
