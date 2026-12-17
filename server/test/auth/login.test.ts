import { describe, expect, it } from "vitest";
import { createPasswordService, type PasswordService } from "../../src/auth/passwords.js";
import { hashToken } from "../../src/auth/tokens.js";
import { AUTH, PASSWORD, useAuthApp } from "../helpers/auth-app.js";
import { validatesAgainst } from "../helpers/contract.js";

const authApp = useAuthApp();

describe("AC-01.6 login and stored sessions", () => {
  it("returns 200 {token, user} and stores only the SHA-256 hash of the token", async () => {
    const { register, login, mongoClient, dbName } = await authApp();
    const registered = await register();

    const response = await login();

    expect(response.status).toBe(200);
    expect(validatesAgainst("AuthResponse", response.body)).toBe(true);
    expect(response.body.user).toEqual(registered.body.user);
    expect(response.body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const sessions = mongoClient.db(dbName).collection("sessions");
    const stored = await sessions.findOne({ tokenHash: hashToken(response.body.token) });
    expect(stored).toMatchObject({
      client: "android",
      userId: expect.anything() as unknown,
      createdAt: expect.any(Date) as unknown,
      lastSeenAt: expect.any(Date) as unknown,
      expiresAt: expect.any(Date) as unknown,
    });
    expect(stored?.["tokenHash"]).toMatch(/^[0-9a-f]{64}$/);
    const everything = JSON.stringify(await sessions.find().toArray());
    expect(everything).not.toContain(response.body.token);
    expect(everything).not.toContain(registered.body.token);
  });

  it("creates a distinct token for every login", async () => {
    const { register, login } = await authApp();
    await register();

    const first = await login();
    const second = await login();

    expect(first.body.token).not.toBe(second.body.token);
  });

  it("has a unique index on the token hash", async () => {
    const { register, mongoClient, dbName } = await authApp();
    await register();

    const indexes = await mongoClient.db(dbName).collection("sessions").indexes();

    expect(indexes).toContainEqual(
      expect.objectContaining({ key: { tokenHash: 1 }, unique: true }),
    );
  });
});

describe("AC-01.7 invalid credentials", () => {
  it("returns the same status, code and body for a wrong password and an unknown email", async () => {
    const { register, login } = await authApp();
    await register();

    const wrongPassword = await login({ password: "synthetic-wrong-password" });
    const unknownEmail = await login({ email: "nobody@example.test" });

    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body).toEqual({
      code: "AUTH_INVALID_CREDENTIALS",
      message: "Invalid email or password.",
      details: [],
    });
    expect(unknownEmail.status).toBe(wrongPassword.status);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it("does the same password-hash work for an unknown email as for a wrong password", async () => {
    const real = createPasswordService();
    const verifications: (string | undefined)[] = [];
    const passwords: PasswordService = {
      hash: (password) => real.hash(password),
      verify(storedHash, password) {
        verifications.push(storedHash);
        return real.verify(storedHash, password);
      },
    };
    const { register, login } = await authApp({ passwords });
    await register();
    verifications.length = 0;

    await login({ password: "synthetic-wrong-password" });
    await login({ email: "nobody@example.test" });

    expect(verifications).toHaveLength(2);
    expect(verifications[0]).toMatch(/^\$argon2id\$/);
    expect(verifications[1]).toBeUndefined();
  });

  it("takes comparable time for an unknown email and a wrong password", async () => {
    const { register, login } = await authApp({ productionHashing: true });
    await register();
    await login({ email: "nobody@example.test" });

    const time = async (overrides: Record<string, unknown>) => {
      const start = performance.now();
      await login(overrides);
      return performance.now() - start;
    };
    const wrong = await time({ password: "synthetic-wrong-password" });
    const unknown = await time({ email: "nobody@example.test" });

    expect(unknown).toBeGreaterThan(wrong / 4);
  });

  it.each([
    ["a malformed email", { email: "not-an-email" }],
    ["a short password", { password: "short" }],
    ["an empty password", { password: "" }],
  ])("returns 401 and not 400 for %s", async (_name, overrides) => {
    const { register, login } = await authApp();
    await register();

    const response = await login(overrides);

    expect(response.status).toBe(401);
    expect(response.body["code"]).toBe("AUTH_INVALID_CREDENTIALS");
  });

  it("accepts the registered credentials with a different email case and spaces", async () => {
    const { register, login } = await authApp();
    await register();

    expect((await login({ email: "  USER1@Example.TEST " })).status).toBe(200);
  });
});

describe("AC-01.21 client field at login", () => {
  it("is required and limited to android or web, and is stored on the session", async () => {
    const { register, login, client, mongoClient, dbName } = await authApp();
    await register();

    const missing = await client.call("POST", `${AUTH}/login`, {
      body: { email: "user1@example.test", password: PASSWORD },
    });
    const other = await login({ client: "desktop" });
    const web = await login({ client: "web" });

    expect(missing.status).toBe(400);
    expect(missing.body["details"]).toContainEqual({ field: "client", code: "REQUIRED" });
    expect(other.status).toBe(400);
    expect(other.body["details"]).toContainEqual({ field: "client", code: "INVALID_VALUE" });
    expect(web.status).toBe(200);
    const stored = await mongoClient
      .db(dbName)
      .collection("sessions")
      .findOne({ tokenHash: hashToken(web.body.token) });
    expect(stored?.["client"]).toBe("web");
  });

  it("does not make authorization depend on the client", async () => {
    const { register, login, me } = await authApp();
    await register();

    const web = await login({ client: "web" });
    const android = await login({ client: "android" });

    expect((await me(web.body.token)).status).toBe(200);
    expect((await me(android.body.token)).status).toBe(200);
  });
});
