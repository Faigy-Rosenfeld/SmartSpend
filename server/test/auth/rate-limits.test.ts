import { describe, expect, it } from "vitest";
import { AUTH, credentials, useAuthApp, type AuthHarness } from "../helpers/auth-app.js";

const authApp = useAuthApp();

const IP_A = "203.0.113.10";
const IP_B = "203.0.113.11";

const registerMany = async (harness: AuthHarness, count: number, ip: string, offset = 0) => {
  const statuses: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const response = await harness.register(credentials(offset + index), { ip });
    statuses.push(response.status);
  }
  return statuses;
};

const loginMany = async (
  harness: AuthHarness,
  emails: string[],
  ip: string,
  password = "synthetic-wrong-password",
) => {
  const statuses: number[] = [];
  for (const email of emails) {
    statuses.push((await harness.login({ email, password }, { ip })).status);
  }
  return statuses;
};

const expectRateLimited = (
  response: Awaited<ReturnType<AuthHarness["login"]>>,
  maxSeconds: number,
) => {
  expect(response.status).toBe(429);
  expect(response.body).toEqual({
    code: "RATE_LIMITED",
    message: "Too many requests.",
    details: [],
  });
  const retryAfter = String(response.headers["retry-after"]);
  expect(retryAfter).toMatch(/^\d+$/);
  expect(Number(retryAfter)).toBeGreaterThanOrEqual(1);
  expect(Number(retryAfter)).toBeLessThanOrEqual(maxSeconds);
  expect(Object.keys(response.headers).filter((name) => /ratelimit/i.test(name))).toEqual([]);
};

describe("AC-01.8 register limit: 5 per hour per IP", () => {
  it("accepts the 5th attempt and rejects the 6th with 429 and Retry-After in seconds", async () => {
    const harness = await authApp();

    const statuses = await registerMany(harness, 5, IP_A);
    const sixth = await harness.register(credentials(6), { ip: IP_A });

    expect(statuses).toEqual([201, 201, 201, 201, 201]);
    expectRateLimited(sixth, 3600);
  });

  it("limits per IP: another address is still accepted", async () => {
    const harness = await authApp();
    await registerMany(harness, 5, IP_A);

    expect((await harness.register(credentials(7), { ip: IP_B })).status).toBe(201);
  });

  it("counts IPv6 addresses of the same /64 together", async () => {
    const harness = await authApp();
    await registerMany(harness, 3, "2001:db8:1:2::1");
    await registerMany(harness, 2, "2001:db8:1:2::ffff", 3);

    const response = await harness.register(credentials(9), { ip: "2001:db8:1:2:aaaa::1" });

    expect(response.status).toBe(429);
  });
});

describe("AC-01.8 login limits", () => {
  it("rejects the 6th login for the same IP and email, and accepts the 5th", async () => {
    const harness = await authApp();
    await harness.register();

    const statuses = await loginMany(
      harness,
      Array(5).fill("user1@example.test") as string[],
      IP_A,
    );
    const sixth = await harness.login({ password: "synthetic-wrong-password" }, { ip: IP_A });

    expect(statuses).toEqual([401, 401, 401, 401, 401]);
    expectRateLimited(sixth, 60);
  });

  it("counts the normalized email, so case and spaces do not avoid the limit", async () => {
    const harness = await authApp();
    await harness.register();
    await loginMany(
      harness,
      ["USER1@example.test", " user1@example.test ", "User1@Example.Test"],
      IP_A,
    );
    await loginMany(harness, ["user1@example.test", "user1@EXAMPLE.test"], IP_A);

    const response = await harness.login({ email: "  user1@example.test" }, { ip: IP_A });

    expect(response.status).toBe(429);
  });

  it("does not block the same email from another IP, or another email from the same IP", async () => {
    const harness = await authApp();
    await harness.register();
    await loginMany(harness, Array(6).fill("user1@example.test") as string[], IP_A);

    expect((await harness.login({}, { ip: IP_B })).status).toBe(200);
    expect((await harness.login({ email: "other@example.test" }, { ip: IP_A })).status).toBe(401);
  });

  it("accepts the 20th login from one IP and rejects the 21st", async () => {
    const harness = await authApp();
    const emails = Array.from({ length: 21 }, (_, index) => `nobody${index}@example.test`);

    const statuses = await loginMany(harness, emails.slice(0, 20), IP_A);
    const response = await harness.login({ email: emails[20] }, { ip: IP_A });

    expect(statuses.every((status) => status === 401)).toBe(true);
    expectRateLimited(response, 60);
  });
});

describe("ADR-0024 §6 what counts", () => {
  it("does not count requests rejected with 400", async () => {
    const harness = await authApp();

    for (let index = 0; index < 8; index += 1) {
      const response = await harness.register(credentials(index, { password: "short" }), {
        ip: IP_A,
      });
      expect(response.status).toBe(400);
    }
    const statuses = await registerMany(harness, 5, IP_A);

    expect(statuses).toEqual([201, 201, 201, 201, 201]);
  });

  it("does not count prose-rule 400s (common password, bad email shape) either", async () => {
    const harness = await authApp();

    for (const overrides of [{ password: "password123" }, { email: "no-at-sign.example.test" }]) {
      for (let index = 0; index < 4; index += 1) {
        expect((await harness.register(overrides, { ip: IP_A })).status).toBe(400);
      }
    }
    const statuses = await registerMany(harness, 5, IP_A);

    expect(statuses).toEqual([201, 201, 201, 201, 201]);
  });

  it("does not count login requests rejected with 400", async () => {
    const harness = await authApp();
    await harness.register();

    for (let index = 0; index < 8; index += 1) {
      const response = await harness.client.call("POST", `${AUTH}/login`, {
        body: { email: "user1@example.test", password: "x" },
        ip: IP_A,
      });
      expect(response.status).toBe(400);
    }
    const statuses = await loginMany(
      harness,
      Array(5).fill("user1@example.test") as string[],
      IP_A,
    );

    expect(statuses).toEqual([401, 401, 401, 401, 401]);
  });

  it("counts every validated request: 201 and 409 on register alike", async () => {
    const harness = await authApp();

    const statuses = await registerMany(harness, 1, IP_A);
    for (let index = 0; index < 4; index += 1) {
      statuses.push((await harness.register(credentials(0), { ip: IP_A })).status);
    }
    const sixth = await harness.register(credentials(5), { ip: IP_A });

    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    expect(sixth.status).toBe(429);
  });

  it("starts a fresh app instance with empty counters", async () => {
    const first = await authApp();
    await registerMany(first, 5, IP_A);
    expect((await first.register(credentials(9), { ip: IP_A })).status).toBe(429);

    const second = await authApp();

    expect((await second.register(credentials(9), { ip: IP_A })).status).toBe(201);
  });

  it("keeps the register and login counters apart", async () => {
    const harness = await authApp();
    await registerMany(harness, 5, IP_A);

    expect((await harness.login({}, { ip: IP_A })).status).toBe(200);
  });
});

describe("AC-09.2 health is never rate-limited", () => {
  it("answers more requests than any auth limit with 200", async () => {
    const harness = await authApp();

    for (let call = 0; call < 130; call += 1) {
      const response = await harness.client.call("GET", "/api/v1/health", { ip: IP_A });
      expect(response.status).toBe(200);
      expect(response.headers["retry-after"]).toBeUndefined();
    }
  }, 60_000);
});
