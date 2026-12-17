import { describe, expect, it } from "vitest";
import { AUTH, credentials, useAuthApp } from "../helpers/auth-app.js";
import { validatesAgainst } from "../helpers/contract.js";

const authApp = useAuthApp();

const details = (body: Record<string, unknown>) =>
  body["details"] as { field: string; code: string }[];

describe("AC-01.9 GET /auth/me", () => {
  it("returns exactly id, email, displayName and language, with a 24-character hex id", async () => {
    const { register, me } = await authApp();
    const { body } = await register({ displayName: "Sample User" });

    const response = await me(body.token);

    expect(response.status).toBe(200);
    expect(Object.keys(response.body).sort()).toEqual(["displayName", "email", "id", "language"]);
    expect(response.body.id).toMatch(/^[0-9a-f]{24}$/);
    expect(response.body).toEqual({
      id: body.user.id,
      email: "user1@example.test",
      displayName: "Sample User",
      language: "he",
    });
    expect(validatesAgainst("User", response.body)).toBe(true);
  });
});

describe("AC-01.10 language", () => {
  it("is changed by PATCH /auth/me and returned to a second session of the same user", async () => {
    const { register, login, me, client } = await authApp();
    const first = await register();
    const second = await login();

    const patched = await client.call("PATCH", `${AUTH}/me`, {
      token: first.body.token,
      body: { language: "en" },
    });

    expect(patched.status).toBe(200);
    expect(patched.body["language"]).toBe("en");
    expect((await me(second.body.token)).body.language).toBe("en");
  });

  it("updates only preferences.language in the stored document and keeps other preferences", async () => {
    const { register, client, mongoClient, dbName } = await authApp();
    const { body } = await register();
    const users = mongoClient.db(dbName).collection("users");
    await users.updateOne({}, { $set: { "preferences.synthetic": "kept" } });

    await client.call("PATCH", `${AUTH}/me`, { token: body.token, body: { language: "en" } });

    const stored = await users.findOne({});
    expect(stored?.["preferences"]).toEqual({ language: "en", synthetic: "kept" });
    expect(stored).not.toHaveProperty("language");
  });

  it("rejects any other value with INVALID_VALUE and keeps the stored language", async () => {
    const { register, me, client } = await authApp();
    const { body } = await register();

    const response = await client.call("PATCH", `${AUTH}/me`, {
      token: body.token,
      body: { language: "fr" },
    });

    expect(response.status).toBe(400);
    expect(response.body["code"]).toBe("VALIDATION_FAILED");
    expect(details(response.body)).toContainEqual({ field: "language", code: "INVALID_VALUE" });
    expect((await me(body.token)).body.language).toBe("he");
  });
});

describe("AC-01.19 displayName with PATCH /auth/me", () => {
  it("changes the display name trimmed and clears it with null", async () => {
    const { register, me, client } = await authApp();
    const { body } = await register({ displayName: "Before" });

    const changed = await client.call("PATCH", `${AUTH}/me`, {
      token: body.token,
      body: { displayName: "  After Name  " },
    });
    const cleared = await client.call("PATCH", `${AUTH}/me`, {
      token: body.token,
      body: { displayName: null },
    });

    expect(changed.body["displayName"]).toBe("After Name");
    expect(cleared.status).toBe(200);
    expect(cleared.body["displayName"]).toBeNull();
    expect((await me(body.token)).body.displayName).toBeNull();
  });

  it.each([
    ["empty", "", "TOO_SHORT"],
    ["whitespace only", "   ", "TOO_SHORT"],
    ["over 50 characters", "n".repeat(51), "TOO_LONG"],
  ])(
    "rejects a %s value and leaves the stored value unchanged",
    async (_name, displayName, code) => {
      const { register, me, client } = await authApp();
      const { body } = await register({ displayName: "Stable Name" });

      const response = await client.call("PATCH", `${AUTH}/me`, {
        token: body.token,
        body: { displayName },
      });

      expect(response.status).toBe(400);
      expect(details(response.body)).toContainEqual({ field: "displayName", code });
      expect((await me(body.token)).body.displayName).toBe("Stable Name");
    },
  );
});

describe("AC-01.22 PATCH /auth/me accepts only displayName and language", () => {
  it.each(["email", "password", "id"])(
    "rejects %s with UNKNOWN_FIELD and changes nothing",
    async (field) => {
      const { register, me, client } = await authApp();
      const { body } = await register();

      const response = await client.call("PATCH", `${AUTH}/me`, {
        token: body.token,
        body: { language: "en", [field]: "synthetic-value-0001" },
      });

      expect(response.status).toBe(400);
      expect(details(response.body)).toContainEqual({ field, code: "UNKNOWN_FIELD" });
      expect((await me(body.token)).body).toEqual(body.user);
    },
  );

  it("rejects an empty body with VALIDATION_FAILED and no details", async () => {
    const { register, client } = await authApp();
    const { body } = await register();

    const response = await client.call("PATCH", `${AUTH}/me`, { token: body.token, body: {} });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", details: [] });
  });
});

describe("AC-01.14 the session decides the user", () => {
  it("ignores a user id in the query and headers and rejects it in the body", async () => {
    const { register, me, client } = await authApp();
    const first = await register();
    const second = await register(credentials(2));

    const viaQuery = await client.call("GET", `${AUTH}/me?userId=${second.body.user.id}`, {
      token: first.body.token,
    });
    const viaHeader = await client.call("GET", `${AUTH}/me`, {
      token: first.body.token,
      headers: { "x-user-id": second.body.user.id },
    });
    const viaBody = await client.call("PATCH", `${AUTH}/me`, {
      token: first.body.token,
      body: { userId: second.body.user.id, language: "en" },
    });

    expect(viaQuery.body).toEqual(first.body.user);
    expect(viaHeader.body).toEqual(first.body.user);
    expect(viaBody.status).toBe(400);
    expect(details(viaBody.body)).toContainEqual({ field: "userId", code: "UNKNOWN_FIELD" });
    expect((await me(second.body.token)).body.language).toBe("he");
  });

  it("changes only the session's user", async () => {
    const { register, me, client } = await authApp();
    const first = await register();
    const second = await register(credentials(2));

    await client.call("PATCH", `${AUTH}/me`, {
      token: first.body.token,
      body: { displayName: "First Only" },
    });

    expect((await me(first.body.token)).body.displayName).toBe("First Only");
    expect((await me(second.body.token)).body.displayName).toBeNull();
  });
});
