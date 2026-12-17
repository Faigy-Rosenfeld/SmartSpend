import { describe, expect, it } from "vitest";
import type { PasswordService } from "../../src/auth/passwords.js";
import { AUTH, PASSWORD, credentials, useAuthApp } from "../helpers/auth-app.js";
import { validatesAgainst } from "../helpers/contract.js";

const authApp = useAuthApp();

describe("ADR-0012 error envelope on every auth error", () => {
  const throwing: PasswordService = {
    hash: () => Promise.reject(new Error("SYNTHETIC_INTERNAL_SECRET")),
    verify: () => Promise.reject(new Error("SYNTHETIC_INTERNAL_SECRET")),
  };

  it("has {code, message, details[]} with English messages and no user data for 400, 401, 409, 429 and 500", async () => {
    const { client, register, login } = await authApp();
    const failing = await authApp({ passwords: throwing });
    await register();
    const token = "C".repeat(43);

    const responses = [
      [400, await register(credentials(2, { password: "short" }))],
      [401, await login({ password: "synthetic-wrong-password" })],
      [401, await client.call("GET", `${AUTH}/me`, { token })],
      [409, await register()],
      [500, await failing.register()],
    ] as const;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await login({ password: "synthetic-wrong-password" }, { ip: "198.51.100.7" });
    }
    const limited = await login({ password: "synthetic-wrong-password" }, { ip: "198.51.100.7" });

    for (const [status, response] of [...responses, [429, limited] as const]) {
      expect(response.status).toBe(status);
      expect(Object.keys(response.body).sort()).toEqual(["code", "details", "message"]);
      expect(Array.isArray(response.body["details"])).toBe(true);
      expect(validatesAgainst("Error", response.body)).toBe(true);
      const message = String(response.body["message"]);
      expect(message).toMatch(/^[A-Za-z][A-Za-z ,.]*$/);
      const text = JSON.stringify(response.body);
      for (const secret of [
        "user1@example.test",
        PASSWORD,
        "synthetic-wrong-password",
        token,
        "SYNTHETIC_INTERNAL_SECRET",
      ]) {
        expect(text).not.toContain(secret);
      }
    }
    expect(responses[4][1].body["code"]).toBe("INTERNAL_ERROR");
  });
});
