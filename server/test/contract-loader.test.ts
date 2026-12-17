import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import {
  CONTRACT_URL,
  ContractError,
  formatContractError,
  loadContract,
  readContract,
} from "../src/contract.js";
import { lazyClient, TEST_DB_NAME } from "./helpers/app.js";
import { at, useContractFiles } from "./helpers/contract-file.js";
import { contract } from "./helpers/contract.js";

const files = useContractFiles();

const build = (contractUrl: URL) => () =>
  buildApp({
    logLevel: "silent",
    mongoClient: lazyClient(),
    dbName: TEST_DB_NAME,
    contractUrl,
  });

const expectContractError = (action: () => unknown, reason: RegExp) => {
  let caught: unknown;
  try {
    action();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ContractError);
  const message = formatContractError(caught as ContractError);
  expect(message).not.toContain("\n");
  expect(message).toMatch(reason);
  return message;
};

describe("ADR-0024 §1 loading", () => {
  it("parses the contract once and caches it", () => {
    expect(loadContract()).toBe(loadContract());
    expect(loadContract()).toBe(contract);
    expect(contract.operations.size).toBeGreaterThanOrEqual(20);
  });

  it("resolves the same file from server/src and server/dist", () => {
    const fromSrc = new URL(
      "../../api/openapi.yaml",
      new URL("../src/contract.ts", import.meta.url),
    );
    const fromDist = new URL(
      "../../api/openapi.yaml",
      new URL("../dist/contract.js", import.meta.url),
    );

    expect(CONTRACT_URL.href).toBe(fromSrc.href);
    expect(fromDist.href).toBe(fromSrc.href);
    expect(CONTRACT_URL.pathname.endsWith("/api/openapi.yaml")).toBe(true);
  });

  it("keeps src and dist at the same depth (rootDir src, outDir dist)", () => {
    const build = JSON.parse(
      readFileSync(new URL("../tsconfig.build.json", import.meta.url), "utf8"),
    ) as { compilerOptions: { rootDir: string; outDir: string } };

    expect(build.compilerOptions).toMatchObject({ rootDir: "src", outDir: "dist" });
  });

  it("lists ajv, yaml, argon2 and @fastify/rate-limit as server dependencies", () => {
    const manifest = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };

    expect(Object.keys(manifest.dependencies)).toEqual(
      expect.arrayContaining(["ajv", "yaml", "argon2", "@fastify/rate-limit"]),
    );
    expect(manifest.dependencies["@fastify/rate-limit"]).toBe("^11.3.0");
    for (const name of ["ajv", "yaml", "argon2", "@fastify/rate-limit"]) {
      expect(manifest.devDependencies).not.toHaveProperty(name);
    }
  });

  it("is reused by the test helper", () => {
    expect(contract).toBe(loadContract());
  });
});

describe("ADR-0024 §2 fail fast with a ContractError", () => {
  it("rejects a missing or unreadable file", () => {
    const message = expectContractError(build(files.missing()), /missing or cannot be read/);

    expect(message).toMatch(/^Invalid contract \(/);
  });

  it("rejects invalid YAML without printing the file content", () => {
    const url = files.writeText("openapi: 3.1.0\nSYNTHETIC_MARKER: [unclosed\n  - : :\n");

    const message = expectContractError(build(url), /not valid YAML/);

    expect(message).not.toContain("SYNTHETIC_MARKER");
  });

  it("rejects a document that is not OpenAPI 3.1.x", () => {
    const url = files.write((document) => {
      document["openapi"] = "3.0.3";
    });

    expectContractError(build(url), /openapi must be 3\.1\.x/);
  });

  it("rejects a contract that lacks an operationId the server binds", () => {
    const url = files.write((document) => {
      delete at(document, "paths", "/api/v1/auth/register")["post"];
    });

    expectContractError(build(url), /operationId register is not in the contract/);
  });

  it("rejects a bound schema that AJV cannot compile", () => {
    const url = files.write((document) => {
      at(document, "components", "schemas", "RegisterRequest")["type"] = "not-a-type";
    });

    expectContractError(build(url), /body schema of register cannot be compiled/);
  });

  it("rejects an operationId that is used twice", () => {
    const url = files.write((document) => {
      at(document, "paths", "/api/v1/health", "get")["operationId"] = "login";
    });

    expectContractError(() => readContract(url), /operationId login is used twice/);
  });

  it("builds the app with the real contract", () => {
    expect(build(CONTRACT_URL)).not.toThrow();
  });
});
