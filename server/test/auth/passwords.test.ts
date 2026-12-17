import * as argon2 from "argon2";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ARGON2_OPTIONS, createPasswordService } from "../../src/auth/passwords.js";
import { TEST_ARGON2_OPTIONS } from "../helpers/auth-app.js";

vi.mock("argon2", async (importOriginal) => {
  const real = await importOriginal<typeof import("argon2")>();
  return { ...real, hash: vi.fn(real.hash) };
});

const hashSpy = vi.mocked(argon2.hash);

beforeEach(() => {
  hashSpy.mockClear();
});

describe("AC-01.5 production Argon2id settings", () => {
  it("pins the production parameters", () => {
    expect(ARGON2_OPTIONS).toEqual({
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  });

  it("hashes with ARGON2_OPTIONS when no options are given", async () => {
    const passwords = createPasswordService();

    const stored = await passwords.hash("SYNTHETIC_PASSWORD");

    expect(hashSpy).toHaveBeenCalledWith("SYNTHETIC_PASSWORD", ARGON2_OPTIONS);
    expect(stored).toMatch(/^\$argon2id\$v=\d+\$m=19456,t=2,p=1\$/);
  });

  it("uses the given options for passwords and for the decoy hash", async () => {
    const passwords = createPasswordService(TEST_ARGON2_OPTIONS);

    await passwords.hash("SYNTHETIC_PASSWORD");

    expect(hashSpy.mock.calls.map(([, options]) => options)).toEqual([
      TEST_ARGON2_OPTIONS,
      TEST_ARGON2_OPTIONS,
    ]);
  });
});

describe("AC-01.7 decoy hash", () => {
  it("is computed when the service is created, not on the first unknown-email login", () => {
    createPasswordService(TEST_ARGON2_OPTIONS);

    expect(hashSpy).toHaveBeenCalledTimes(1);
  });

  it("is computed once and reused by later unknown-email logins", async () => {
    const passwords = createPasswordService(TEST_ARGON2_OPTIONS);

    await passwords.verify(undefined, "synthetic-wrong-password");
    await passwords.verify(undefined, "synthetic-wrong-password");

    expect(hashSpy).toHaveBeenCalledTimes(1);
  });

  it("recovers after a failed computation instead of caching the rejection", async () => {
    hashSpy.mockRejectedValueOnce(new Error("SYNTHETIC_HASH_FAILURE"));
    const passwords = createPasswordService(TEST_ARGON2_OPTIONS);

    await expect(passwords.verify(undefined, "synthetic-wrong-password")).rejects.toThrow(
      "SYNTHETIC_HASH_FAILURE",
    );
    await expect(passwords.verify(undefined, "synthetic-wrong-password")).resolves.toBe(false);
    await expect(passwords.verify(undefined, "synthetic-wrong-password")).resolves.toBe(false);

    expect(hashSpy).toHaveBeenCalledTimes(2);
  });
});
