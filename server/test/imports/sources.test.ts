// AC-02.15: import sources (ADR-0013 §Import sources).
import { describe, expect, it } from "vitest";
import { validatesAgainst } from "../helpers/contract.js";
import { fixtureBytes, SOURCES, useImportsApp } from "./helpers.js";

const setup = useImportsApp();

interface SourceBody {
  id: string;
  name: string;
  provider: string;
  createdAt: string;
}

describe("AC-02.15 POST /import-sources", () => {
  it("creates a source with the trimmed name and provider isracard set by the server", async () => {
    const { client, first } = await setup();
    const response = await client.call<SourceBody>("POST", SOURCES, {
      token: first.token,
      body: { name: "  My Sample Card  " },
    });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{24}$/) as string,
      name: "My Sample Card",
      provider: "isracard",
      createdAt: expect.any(String) as string,
    });
    expect(validatesAgainst("ImportSource", response.body)).toBe(true);
  });

  it.each([
    ["an empty name", { name: "" }, "name", "TOO_SHORT"],
    ["a whitespace-only name", { name: "   " }, "name", "TOO_SHORT"],
    ["a name over 40 characters", { name: "x".repeat(41) }, "name", "TOO_LONG"],
    ["a missing name", {}, "name", "REQUIRED"],
    [
      "a provider sent by the client",
      { name: "Sample", provider: "isracard" },
      "provider",
      "UNKNOWN_FIELD",
    ],
  ])("rejects %s with 400 VALIDATION_FAILED", async (_label, body, field, code) => {
    const { client, first, sources } = await setup();
    const response = await client.call("POST", SOURCES, { token: first.token, body });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", details: [{ field, code }] });
    expect(await sources.countDocuments()).toBe(0);
  });

  it("accepts a name of exactly 40 characters after trimming", async () => {
    const { client, first } = await setup();
    const response = await client.call("POST", SOURCES, {
      token: first.token,
      body: { name: ` ${"x".repeat(40)} ` },
    });
    expect(response.status).toBe(201);
  });

  it("returns 409 IMPORT_SOURCE_NAME_TAKEN for the same name in another case, but not for another user", async () => {
    const { client, first, second } = await setup();
    await client.call("POST", SOURCES, { token: first.token, body: { name: "My Card" } });
    const taken = await client.call("POST", SOURCES, {
      token: first.token,
      body: { name: " my CARD " },
    });
    expect(taken.status).toBe(409);
    expect(taken.body).toMatchObject({ code: "IMPORT_SOURCE_NAME_TAKEN", details: [] });
    const other = await client.call("POST", SOURCES, {
      token: second.token,
      body: { name: "My Card" },
    });
    expect(other.status).toBe(201);
  });

  it("returns 409 IMPORT_SOURCE_LIMIT_REACHED for the 21st source", async () => {
    const { client, first, sources } = await setup();
    for (let n = 1; n <= 20; n++) {
      const created = await client.call("POST", SOURCES, {
        token: first.token,
        body: { name: `Card ${n}` },
      });
      expect(created.status).toBe(201);
    }
    const over = await client.call("POST", SOURCES, {
      token: first.token,
      body: { name: "Card 21" },
    });
    expect(over.status).toBe(409);
    expect(over.body).toMatchObject({ code: "IMPORT_SOURCE_LIMIT_REACHED" });
    expect(await sources.countDocuments()).toBe(20);
  });

  it("requires authentication", async () => {
    const { client } = await setup();
    const response = await client.call("POST", SOURCES, { body: { name: "Sample" } });
    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: "AUTH_UNAUTHENTICATED" });
  });
});

describe("AC-02.15 GET /import-sources", () => {
  it("lists only the caller's sources, oldest first, not paginated", async () => {
    const { client, first, second, time } = await setup();
    for (const name of ["Zeta", "Alpha", "Mid"]) {
      await client.call("POST", SOURCES, { token: first.token, body: { name } });
      time.now = new Date(time.now.getTime() + 1000);
    }
    await client.call("POST", SOURCES, { token: second.token, body: { name: "Other" } });

    const response = await client.call<{ items: SourceBody[]; nextCursor?: unknown }>(
      "GET",
      SOURCES,
      {
        token: first.token,
      },
    );
    expect(response.status).toBe(200);
    expect(response.body.items.map((item) => item.name)).toEqual(["Zeta", "Alpha", "Mid"]);
    expect(response.body).not.toHaveProperty("nextCursor");
    expect(validatesAgainst("ImportSourceList", response.body)).toBe(true);
  });

  it("returns an empty list for a user without sources and 401 without a token", async () => {
    const { client, first } = await setup();
    expect((await client.call("GET", SOURCES, { token: first.token })).body).toEqual({ items: [] });
    expect((await client.call("GET", SOURCES)).status).toBe(401);
  });

  it("has no rename and no delete of a source", async () => {
    const { client, first, createSource } = await setup();
    const id = await createSource(first);
    expect((await client.call("DELETE", `${SOURCES}/${id}`, { token: first.token })).status).toBe(
      404,
    );
    expect(
      (
        await client.call("PATCH", `${SOURCES}/${id}`, {
          token: first.token,
          body: { name: "New" },
        })
      ).status,
    ).toBe(404);
  });
});

describe("AC-02.15 upload needs a source of the caller", () => {
  it.each([
    ["an unknown", () => "0".repeat(24)],
    ["a malformed", () => "not-an-id"],
    ["an upper-case", () => "A".repeat(24)],
    ["an empty", () => ""],
  ])(
    "returns 404 IMPORT_SOURCE_NOT_FOUND for %s sourceId and stores nothing",
    async (_label, id) => {
      const { first, upload, imports, rows } = await setup();
      const response = await upload(first, id(), fixtureBytes("normal-month"));
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: "IMPORT_SOURCE_NOT_FOUND", details: [] });
      expect(await imports.countDocuments()).toBe(0);
      expect(await rows.countDocuments()).toBe(0);
    },
  );

  it("returns 404 IMPORT_SOURCE_NOT_FOUND for another user's source", async () => {
    const { first, second, createSource, upload, imports } = await setup();
    const others = await createSource(second);
    const response = await upload(first, others, fixtureBytes("normal-month"));
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: "IMPORT_SOURCE_NOT_FOUND" });
    expect(await imports.countDocuments()).toBe(0);
  });
});
