import { describe, expect, it } from "vitest";
import { AUTH, PASSWORD, useAuthApp } from "../helpers/auth-app.js";
import { captureLogs } from "../helpers/log-capture.js";

const authApp = useAuthApp();

describe("AC-01.15 and AC-09.4 no secrets in logs or error bodies", () => {
  it("logs no password, token, email or Authorization value for register, login and an authenticated route", async () => {
    const logs = captureLogs();
    const { register, login, me, client } = await authApp({
      logLevel: "trace",
      logStream: logs.stream,
    });

    const registered = await register({ displayName: "Sample Logged Name" });
    const signedIn = await login();
    await me(signedIn.body.token);
    await login({ password: "synthetic-wrong-password" });
    await client.call("GET", `${AUTH}/me`, { token: "A".repeat(43) });
    await client.call("POST", `${AUTH}/logout`, { token: registered.body.token });

    const text = logs.text();
    expect(logs.entries().length).toBeGreaterThan(0);
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain("synthetic-wrong-password");
    expect(text).not.toContain(registered.body.token);
    expect(text).not.toContain(signedIn.body.token);
    expect(text).not.toContain("A".repeat(43));
    expect(text).not.toContain("Bearer");
    expect(text).not.toContain("user1@example.test");
    expect(text).not.toContain("Sample Logged Name");
  });

  it("puts no password, token or email in error bodies", async () => {
    const { register, login, client } = await authApp();
    await register();
    const token = "B".repeat(43);

    const responses = [
      await register(),
      await register({ password: "short", email: "bad email" }),
      await login({ password: "synthetic-wrong-password" }),
      await client.call("GET", `${AUTH}/me`, { token }),
    ];

    for (const response of responses) {
      const text = JSON.stringify(response.body);
      expect(text).not.toContain(PASSWORD);
      expect(text).not.toContain("synthetic-wrong-password");
      expect(text).not.toContain(token);
      expect(text).not.toContain("user1@example.test");
      expect(text).not.toContain("bad email");
    }
  });
});
