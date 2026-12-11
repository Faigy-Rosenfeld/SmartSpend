import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config.js";
import { validEnv } from "./helpers/env.js";

const problemsFor = (env: Record<string, string | undefined>): readonly string[] => {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error.problems;
    throw error;
  }
  return [];
};

describe("AC-3 config", () => {
  it("reads valid values", () => {
    expect(
      loadConfig({
        NODE_ENV: "production",
        HOST: "0.0.0.0",
        PORT: "8080",
        MONGODB_URI: "mongodb+srv://synthetic-host.invalid",
        MONGODB_DB_NAME: "synthetic_db-1",
        LOG_LEVEL: "debug",
      }),
    ).toEqual({
      nodeEnv: "production",
      host: "0.0.0.0",
      port: 8080,
      mongodbUri: "mongodb+srv://synthetic-host.invalid",
      mongodbDbName: "synthetic_db-1",
      logLevel: "debug",
    });
  });

  it("applies defaults", () => {
    expect(loadConfig(validEnv)).toEqual({
      nodeEnv: "development",
      host: "127.0.0.1",
      port: 3000,
      mongodbUri: validEnv.MONGODB_URI,
      mongodbDbName: "smartspend",
      logLevel: "info",
    });
  });

  it("defaults LOG_LEVEL to silent when NODE_ENV=test", () => {
    expect(loadConfig({ ...validEnv, NODE_ENV: "test" }).logLevel).toBe("silent");
    expect(loadConfig({ ...validEnv, NODE_ENV: "test", LOG_LEVEL: "warn" }).logLevel).toBe("warn");
  });

  it("requires MONGODB_URI", () => {
    expect(problemsFor({})).toEqual([expect.stringContaining("MONGODB_URI")]);
    expect(problemsFor({ MONGODB_URI: "" })).toEqual([expect.stringContaining("MONGODB_URI")]);
  });

  it.each([
    ["NODE_ENV", "SYNTHETIC_BAD"],
    ["HOST", "SYNTHETIC BAD"],
    ["PORT", "SYNTHETIC_BAD"],
    ["MONGODB_URI", "http://SYNTHETIC_BAD"],
    ["MONGODB_DB_NAME", "SYNTHETIC BAD!"],
    ["LOG_LEVEL", "SYNTHETIC_BAD"],
  ])("rejects invalid %s naming the variable but never the value", (name, value) => {
    const problems = problemsFor({ ...validEnv, [name]: value });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(name);
    expect(problems.join(" ")).not.toContain("SYNTHETIC");
  });

  it.each([
    ["PORT", "0"],
    ["PORT", "65536"],
    ["MONGODB_DB_NAME", "a".repeat(64)],
  ])("rejects out-of-range %s", (name, value) => {
    expect(problemsFor({ ...validEnv, [name]: value })).toEqual([expect.stringContaining(name)]);
  });

  it("reports every problem at once", () => {
    expect(problemsFor({ PORT: "0", LOG_LEVEL: "x" })).toHaveLength(3);
  });
});
