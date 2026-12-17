import { describe, expect, it } from "vitest";
import {
  ABSOLUTE_LIFETIME_MS,
  IDLE_TIMEOUT_MS,
  TOUCH_INTERVAL_MS,
} from "../../src/auth/sessions.js";
import { hashToken } from "../../src/auth/tokens.js";
import { AUTH, useAuthApp } from "../helpers/auth-app.js";

const authApp = useAuthApp();

const START = new Date("2026-01-01T00:00:00.000Z");
const HOUR = TOUCH_INTERVAL_MS;
const DAY = 24 * HOUR;

function steppedClock() {
  let current = START.getTime();
  return {
    now: () => new Date(current),
    advance: (ms: number) => {
      current += ms;
    },
  };
}

const sessionOf = async (harness: Awaited<ReturnType<typeof authApp>>, token: string) => {
  const stored = await harness.mongoClient
    .db(harness.dbName)
    .collection("sessions")
    .findOne({ tokenHash: hashToken(token) });
  if (!stored) throw new Error("session not found");
  return stored as unknown as { lastSeenAt: Date; expiresAt: Date; createdAt: Date };
};

describe("AC-01.11 logout", () => {
  it("returns 204, deletes the session and rejects the token afterwards", async () => {
    const harness = await authApp();
    const { register, login, me, client, mongoClient, dbName } = harness;
    await register();
    const first = await login();
    const second = await login();

    const response = await client.call("POST", `${AUTH}/logout`, { token: first.body.token });

    expect(response.status).toBe(204);
    expect(response.body).toBeUndefined();
    const after = await me(first.body.token);
    expect(after.status).toBe(401);
    expect(after.body).toMatchObject({ code: "AUTH_UNAUTHENTICATED", details: [] });
    expect((await me(second.body.token)).status).toBe(200);
    expect(
      await mongoClient
        .db(dbName)
        .collection("sessions")
        .countDocuments({ tokenHash: hashToken(first.body.token) }),
    ).toBe(0);
  });

  it("rejects a second logout with the same token", async () => {
    const { register, client } = await authApp();
    const { body } = await register();
    await client.call("POST", `${AUTH}/logout`, { token: body.token });

    const again = await client.call("POST", `${AUTH}/logout`, { token: body.token });

    expect(again.status).toBe(401);
  });
});

describe("AC-01.12 session lifetime", () => {
  it("creates a session that expires after 7 days and has a TTL index on expiresAt", async () => {
    const clock = steppedClock();
    const harness = await authApp({ clock: clock.now });
    const { body } = await harness.register();

    const session = await sessionOf(harness, body.token);
    const indexes = await harness.mongoClient.db(harness.dbName).collection("sessions").indexes();

    expect(session.expiresAt.getTime()).toBe(START.getTime() + IDLE_TIMEOUT_MS);
    expect(indexes).toContainEqual(
      expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 }),
    );
  });

  it("rejects a session idle for more than 7 days", async () => {
    const clock = steppedClock();
    const { register, me } = await authApp({ clock: clock.now });
    const { body } = await register();

    clock.advance(IDLE_TIMEOUT_MS - HOUR);
    expect((await me(body.token)).status).toBe(200);
    clock.advance(IDLE_TIMEOUT_MS + HOUR);
    const response = await me(body.token);

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: "AUTH_UNAUTHENTICATED" });
  });

  it("keeps a session valid while it is used within 7 days (sliding)", async () => {
    const clock = steppedClock();
    const { register, me } = await authApp({ clock: clock.now });
    const { body } = await register();

    for (let step = 0; step < 4; step += 1) {
      clock.advance(6 * DAY);
      expect((await me(body.token)).status).toBe(200);
    }
  });

  it("rejects a session older than 30 days even when it is used every day", async () => {
    const clock = steppedClock();
    const harness = await authApp({ clock: clock.now });
    const { body } = await harness.register();

    for (let day = 1; day <= 29; day += 1) {
      clock.advance(DAY);
      expect((await harness.me(body.token)).status).toBe(200);
      const { expiresAt, createdAt } = await sessionOf(harness, body.token);
      expect(expiresAt.getTime()).toBeLessThanOrEqual(createdAt.getTime() + ABSOLUTE_LIFETIME_MS);
    }
    clock.advance(2 * DAY);
    const response = await harness.me(body.token);

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: "AUTH_UNAUTHENTICATED" });
  });

  it("updates lastSeenAt at most once per hour and moves expiresAt with it", async () => {
    const clock = steppedClock();
    const harness = await authApp({ clock: clock.now });
    const { body } = await harness.register();

    clock.advance(HOUR - 1);
    await harness.me(body.token);
    const early = await sessionOf(harness, body.token);
    clock.advance(1);
    await harness.me(body.token);
    const late = await sessionOf(harness, body.token);

    expect(early.lastSeenAt.getTime()).toBe(START.getTime());
    expect(late.lastSeenAt.getTime()).toBe(START.getTime() + HOUR);
    expect(late.expiresAt.getTime()).toBe(START.getTime() + HOUR + IDLE_TIMEOUT_MS);
  });

  it("never lets expiresAt exceed createdAt plus 30 days", async () => {
    const clock = steppedClock();
    const harness = await authApp({ clock: clock.now });
    const { body } = await harness.register();

    for (const step of [6, 6, 6, 6, 5]) {
      clock.advance(step * DAY);
      await harness.me(body.token);
    }
    const session = await sessionOf(harness, body.token);

    expect(session.expiresAt.getTime()).toBe(START.getTime() + ABSOLUTE_LIFETIME_MS);
  });
});

describe("AC-01.13 protected endpoints", () => {
  const endpoints = [
    ["POST", `${AUTH}/logout`, undefined],
    ["GET", `${AUTH}/me`, undefined],
    ["PATCH", `${AUTH}/me`, { language: "en" }],
  ] as const;

  const badTokens: [string, Record<string, string>][] = [
    ["a missing header", {}],
    ["a non-bearer scheme", { authorization: "Basic dXNlcjpwYXNz" }],
    ["an empty bearer token", { authorization: "Bearer " }],
    ["a malformed token", { authorization: "Bearer not-a-real-token" }],
    ["an unknown well-formed token", { authorization: `Bearer ${"A".repeat(43)}` }],
  ];

  it.each(endpoints.flatMap((endpoint) => badTokens.map((bad) => [...endpoint, ...bad] as const)))(
    "%s %s rejects %s with 401 AUTH_UNAUTHENTICATED",
    async (method, url, body, _name, headers) => {
      const { client } = await authApp();

      const response = await client.call(method, url, { headers, ...(body ? { body } : {}) });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        code: "AUTH_UNAUTHENTICATED",
        message: "Authentication required.",
        details: [],
      });
    },
  );

  it("rejects an expired token on every protected endpoint", async () => {
    const clock = steppedClock();
    const { register, client } = await authApp({ clock: clock.now });
    const { body } = await register();
    clock.advance(IDLE_TIMEOUT_MS + HOUR);

    for (const [method, url, payload] of endpoints) {
      const response = await client.call(method, url, {
        token: body.token,
        ...(payload ? { body: payload } : {}),
      });
      expect(response.status).toBe(401);
      expect(response.body["code"]).toBe("AUTH_UNAUTHENTICATED");
    }
  });

  it("does not need a token for health, register or login", async () => {
    const { client, register, login } = await authApp();

    expect((await register()).status).toBe(201);
    expect((await login()).status).toBe(200);
    expect((await client.call("GET", "/api/v1/health")).status).toBe(200);
  });
});
