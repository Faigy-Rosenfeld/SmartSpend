import { describe, expect, it } from "vitest";
import { COMMON_PASSWORDS } from "../../src/auth/common-passwords.js";
import { AUTH, PASSWORD, credentials, useAuthApp } from "../helpers/auth-app.js";
import { validatesAgainst } from "../helpers/contract.js";

const authApp = useAuthApp();

const detailsOf = (body: Record<string, unknown>) =>
  body["details"] as { field: string; code: string }[];

describe("AC-01.1 register returns a signed-in user", () => {
  it("returns 201 {token, user} and the token works on /auth/me, with no password or hash", async () => {
    const { register, me } = await authApp();

    const response = await register();

    expect(response.status).toBe(201);
    expect(Object.keys(response.body).sort()).toEqual(["token", "user"]);
    expect(Object.keys(response.body.user).sort()).toEqual([
      "displayName",
      "email",
      "id",
      "language",
    ]);
    expect(validatesAgainst("AuthResponse", response.body)).toBe(true);
    expect(JSON.stringify(response.body)).not.toMatch(/password|argon2|hash/i);
    const profile = await me(response.body.token);
    expect(profile.status).toBe(200);
    expect(profile.body).toEqual(response.body.user);
  });
});

describe("AC-01.2 email normalization", () => {
  it("trims and lowercases the email so login with the normalized email succeeds", async () => {
    const { register, login, mongoClient, dbName } = await authApp();

    const registered = await register({ email: "  User@Example.com " });
    const signedIn = await login({ email: "user@example.com" });

    expect(registered.status).toBe(201);
    expect(registered.body.user.email).toBe("user@example.com");
    expect(signedIn.status).toBe(200);
    const stored = await mongoClient.db(dbName).collection("users").findOne({});
    expect(stored?.["email"]).toBe("user@example.com");
  });

  it("has a unique index on the normalized email", async () => {
    const { register, mongoClient, dbName } = await authApp();
    await register();

    const indexes = await mongoClient.db(dbName).collection("users").indexes();

    expect(indexes).toContainEqual(expect.objectContaining({ key: { email: 1 }, unique: true }));
  });
});

describe("AC-01.3 duplicate email", () => {
  it.each(["user1@example.test", "USER1@EXAMPLE.TEST", "  user1@example.test  "])(
    "returns 409 EMAIL_ALREADY_REGISTERED for %j and creates no second account",
    async (email) => {
      const { register, mongoClient, dbName } = await authApp();
      await register();

      const response = await register({ email });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        code: "EMAIL_ALREADY_REGISTERED",
        message: "email already registered",
        details: [],
      });
      expect(await mongoClient.db(dbName).collection("users").countDocuments()).toBe(1);
    },
  );
});

describe("AC-01.4 password rules", () => {
  it.each([
    ["short", "a".repeat(9), "TOO_SHORT"],
    ["long", "a".repeat(129), "TOO_LONG"],
  ])("rejects a %s password with 400 and a details entry", async (_name, password, code) => {
    const { register } = await authApp();

    const response = await register({ password });

    expect(response.status).toBe(400);
    expect(response.body["code"]).toBe("VALIDATION_FAILED");
    expect(detailsOf(response.body)).toContainEqual({ field: "password", code });
  });

  it("accepts the 10 and 128 character limits", async () => {
    const { register } = await authApp();

    expect((await register({ password: "k7m2p9x4q1" })).status).toBe(201);
    expect(
      (await register({ email: "other@example.test", password: "x".repeat(128) })).status,
    ).toBe(201);
  });

  it.each(["password123", "PassWord123", "QWERTYUIOP"])(
    "rejects the common password %j with PASSWORD_TOO_COMMON",
    async (password) => {
      const { register } = await authApp();

      const response = await register({ password });

      expect(response.status).toBe(400);
      expect(detailsOf(response.body)).toEqual([
        { field: "password", code: "PASSWORD_TOO_COMMON" },
      ]);
    },
  );

  it("reports TOO_SHORT only for a short common-looking password", async () => {
    const { register } = await authApp();

    const response = await register({ password: "123456" });

    expect(detailsOf(response.body)).toEqual([{ field: "password", code: "TOO_SHORT" }]);
  });

  it("keeps the bundled list lowercase and at least 10 characters per entry", () => {
    expect(COMMON_PASSWORDS.length).toBeGreaterThan(50);
    for (const entry of COMMON_PASSWORDS) {
      expect(entry).toBe(entry.toLowerCase());
      expect(entry.length).toBeGreaterThanOrEqual(10);
    }
  });

  it.each(["alllowercaseletters", "ONLYUPPERCASELETTERS", "12345678901234567", "!!!!????....,,,,"])(
    "accepts %j with no composition mix",
    async (password) => {
      const { register } = await authApp();

      expect((await register({ password })).status).toBe(201);
    },
  );
});

describe("AC-01.5 Argon2id hashing", () => {
  it("stores an Argon2id hash with m >= 19 MiB, t >= 2, p = 1 and no plain password", async () => {
    const { register, mongoClient, dbName } = await authApp({ productionHashing: true });
    await register();

    const stored = await mongoClient.db(dbName).collection("users").findOne({});

    const hash = String(stored?.["passwordHash"]);
    const match = /^\$argon2id\$v=\d+\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(hash);
    expect(match).not.toBeNull();
    expect(Number(match?.[1])).toBeGreaterThanOrEqual(19 * 1024);
    expect(Number(match?.[2])).toBeGreaterThanOrEqual(2);
    expect(Number(match?.[3])).toBe(1);
    expect(JSON.stringify(stored)).not.toContain(PASSWORD);
  });
});

describe("AC-01.10 language at register", () => {
  it("defaults to he and stores en when given", async () => {
    const { register, login, me } = await authApp();

    const defaulted = await register();
    const english = await register({ email: "english@example.test", language: "en" });
    const second = await login({ email: "english@example.test" });

    expect(defaulted.body.user.language).toBe("he");
    expect(english.body.user.language).toBe("en");
    expect((await me(second.body.token)).body.language).toBe("en");
  });

  it("stores the language as preferences.language and no top-level language field", async () => {
    const { register, mongoClient, dbName } = await authApp();
    await register({ language: "en" });

    const stored = await mongoClient.db(dbName).collection("users").findOne({});

    expect(stored?.["preferences"]).toEqual({ language: "en" });
    expect(stored).not.toHaveProperty("language");
  });

  it("rejects another language with INVALID_VALUE", async () => {
    const { register } = await authApp();

    const response = await register({ language: "fr" });

    expect(response.status).toBe(400);
    expect(detailsOf(response.body)).toContainEqual({ field: "language", code: "INVALID_VALUE" });
  });
});

describe("AC-01.19 displayName at register", () => {
  it("is null when absent and stored trimmed when sent", async () => {
    const { register } = await authApp();

    const without = await register();
    const trimmed = await register({ email: "named@example.test", displayName: "  Sample User  " });

    expect(without.body.user.displayName).toBeNull();
    expect(trimmed.body.user.displayName).toBe("Sample User");
  });

  it.each([
    ["empty", "", "TOO_SHORT"],
    ["whitespace only", "   ", "TOO_SHORT"],
    ["over 50 characters", "n".repeat(51), "TOO_LONG"],
  ])("rejects a %s displayName", async (_name, displayName, code) => {
    const { register, mongoClient, dbName } = await authApp();

    const response = await register({ displayName });

    expect(response.status).toBe(400);
    expect(detailsOf(response.body)).toContainEqual({ field: "displayName", code });
    expect(await mongoClient.db(dbName).collection("users").countDocuments()).toBe(0);
  });

  it("accepts exactly 50 characters", async () => {
    const { register } = await authApp();

    expect((await register({ displayName: "n".repeat(50) })).status).toBe(201);
  });
});

describe("AC-01.20 email validation", () => {
  const cases: [string, string, string][] = [
    ["over 254 characters", `${"a".repeat(250)}@b.cd`, "TOO_LONG"],
    ["without @", "user.example.test", "INVALID_FORMAT"],
    ["with two @", "a@b@example.test", "INVALID_FORMAT"],
    ["with an empty local part", "@example.test", "INVALID_FORMAT"],
    ["with a domain without a dot", "user@localhost", "INVALID_FORMAT"],
    ["with an empty domain", "user@", "INVALID_FORMAT"],
    ["containing a space", "us er@example.test", "INVALID_FORMAT"],
  ];

  it.each(cases)("rejects an email %s and creates no account", async (_name, email, code) => {
    const { register, mongoClient, dbName } = await authApp();

    const response = await register({ email });

    expect(response.status).toBe(400);
    expect(response.body["code"]).toBe("VALIDATION_FAILED");
    expect(detailsOf(response.body)).toContainEqual({ field: "email", code });
    expect(await mongoClient.db(dbName).collection("users").countDocuments()).toBe(0);
  });

  it("applies the 254 character limit after trimming", async () => {
    const { register } = await authApp();
    const email = `${"a".repeat(248)}@b.cd`;

    const response = await register({ email: `   ${email}   ` });

    expect(email).toHaveLength(253);
    expect(response.status).toBe(201);
  });

  it("reports an email and a password problem together", async () => {
    const { register } = await authApp();

    const response = await register({ email: "nope", password: "password123" });

    expect(detailsOf(response.body)).toEqual([
      { field: "email", code: "INVALID_FORMAT" },
      { field: "password", code: "PASSWORD_TOO_COMMON" },
    ]);
  });
});

describe("AC-01.21 client field", () => {
  it("is required and limited to android or web", async () => {
    const { client } = await authApp();
    const withoutClient = { ...credentials(1), client: undefined };

    const missing = await client.call("POST", `${AUTH}/register`, { body: withoutClient });
    const other = await client.call("POST", `${AUTH}/register`, {
      body: credentials(1, { client: "ios" }),
    });

    expect(missing.status).toBe(400);
    expect(detailsOf(missing.body)).toContainEqual({ field: "client", code: "REQUIRED" });
    expect(other.status).toBe(400);
    expect(detailsOf(other.body)).toContainEqual({ field: "client", code: "INVALID_VALUE" });
  });

  it("stores the client on the session and accepts web", async () => {
    const { register, mongoClient, dbName } = await authApp();

    const response = await register({ client: "web" });

    expect(response.status).toBe(201);
    const session = await mongoClient.db(dbName).collection("sessions").findOne({});
    expect(session?.["client"]).toBe("web");
  });
});
