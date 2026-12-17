import { Ajv2020 } from "ajv/dist/2020.js";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { API_PREFIX } from "../src/app.js";
import { ERROR_CODES, ERROR_DETAIL_CODES } from "../src/errors.js";
import { appRegistry } from "./helpers/app.js";
import { contract } from "./helpers/contract.js";

const registry = appRegistry();
afterEach(registry.closeAll);

const ajv = new Ajv2020({ allErrors: true, strict: false });
const compiler = ({ schema }: { schema: unknown }) => {
  const validate = ajv.compile(schema as object);
  return (data: unknown) =>
    validate(data) ? { value: data } : { error: [...(validate.errors ?? [])] as never };
};

const schema = {
  type: "object",
  minProperties: 1,
  additionalProperties: false,
  properties: {
    name: { type: "string", pattern: "^[a-z]+$" },
    nested: {
      type: "object",
      properties: { deep: { type: "string", minLength: 2 } },
    },
    kind: { allOf: [{ enum: ["a"] }, { enum: ["a", "b"] }, { type: "string", enum: ["a"] }] },
    count: { type: "integer" },
  },
};

const post = async (body: object) => {
  const app = registry.create();
  app.post(
    `${API_PREFIX}/t`,
    { schema: { body: schema }, validatorCompiler: compiler },
    () => ({}),
  );
  await app.ready();
  return request(app.server).post(`${API_PREFIX}/t`).send(body);
};

describe("ADR-0024 §4 mapping of validation failures", () => {
  it("joins nested property paths with dots", async () => {
    const response = await post({ nested: { deep: "x" } });

    expect(response.body).toEqual({
      code: "VALIDATION_FAILED",
      message: "The request is not valid.",
      details: [{ field: "nested.deep", code: "TOO_SHORT" }],
    });
  });

  it("maps pattern and type to INVALID_FORMAT", async () => {
    const response = await post({ name: "UPPER", count: "x" });

    expect((response.body as { details: unknown }).details).toEqual([
      { field: "name", code: "INVALID_FORMAT" },
      { field: "count", code: "INVALID_FORMAT" },
    ]);
  });

  it("gives VALIDATION_FAILED with no details for minProperties and for a non-object body", async () => {
    const empty = await post({});
    const whole = await post([1]);

    expect(empty.status).toBe(400);
    expect(empty.body).toMatchObject({ code: "VALIDATION_FAILED", details: [] });
    expect(whole.status).toBe(400);
    expect(whole.body).toMatchObject({ code: "VALIDATION_FAILED", details: [] });
  });

  it("reports duplicate (field, code) items once and never sets message", async () => {
    const response = await post({ kind: "z" });

    const items = (response.body as { details: unknown }).details as {
      field: string;
      code: string;
      message?: string;
    }[];
    expect(
      items.filter((item) => item.field === "kind" && item.code === "INVALID_VALUE"),
    ).toHaveLength(1);
    for (const item of items) expect(item).not.toHaveProperty("message");
  });

  it("reports an unknown property with its own name", async () => {
    const response = await post({ name: "ok", surprise: 1 });

    expect((response.body as { details: unknown }).details).toEqual([
      { field: "surprise", code: "UNKNOWN_FIELD" },
    ]);
  });
});

describe("ADR-0024 §4 error codes match the contract", () => {
  const enumOf = (name: string): string[] => {
    const schemas = (
      contract.document["components"] as { schemas: Record<string, { enum: string[] }> }
    ).schemas;
    return schemas[name]?.enum ?? [];
  };

  it("has every TypeScript ErrorCode in the contract ErrorCode enum", () => {
    expect(ERROR_CODES.length).toBeGreaterThan(0);
    for (const code of ERROR_CODES) expect(enumOf("ErrorCode")).toContain(code);
  });

  it("has every TypeScript ErrorDetailCode in the contract ErrorDetailCode enum", () => {
    expect(ERROR_DETAIL_CODES.length).toBeGreaterThan(0);
    for (const code of ERROR_DETAIL_CODES) expect(enumOf("ErrorDetailCode")).toContain(code);
  });
});
