import { Ajv2020 } from "ajv/dist/2020.js";
import type { AnySchema, ErrorObject } from "ajv";
import type { FastifySchema, FastifySchemaCompiler } from "fastify";
import {
  ContractError,
  type Contract,
  type ContractOperation,
  type JsonObject,
} from "./contract.js";

export const CONTRACT_SCHEMA_ID = "contract";

export type HttpPart = "body" | "querystring" | "params" | "headers";

const HTTP_PART_BY_LOCATION = {
  query: "querystring",
  path: "params",
  header: "headers",
} as const;

export function rewriteRefs(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(rewriteRefs);
  if (typeof node !== "object" || node === null) return node;
  return Object.fromEntries(
    Object.entries(node).map(([key, value]) => [
      key,
      key === "$ref" && typeof value === "string" && value.startsWith("#/")
        ? `${CONTRACT_SCHEMA_ID}${value}`
        : rewriteRefs(value),
    ]),
  );
}

export function createContractAjv(contract: Contract, coerceTypes: false | "array"): Ajv2020 {
  const ajv = new Ajv2020({
    strict: false,
    allErrors: true,
    removeAdditional: false,
    useDefaults: true,
    validateFormats: false,
    coerceTypes,
  });
  ajv.addSchema({ $id: CONTRACT_SCHEMA_ID, components: contract.document["components"] });
  return ajv;
}

export function buildRequestSchema(operation: ContractOperation): FastifySchema {
  const schema: Partial<Record<HttpPart, JsonObject>> = {};
  if (operation.bodySchema) schema.body = rewriteRefs(operation.bodySchema) as JsonObject;
  for (const [location, part] of Object.entries(HTTP_PART_BY_LOCATION)) {
    const parameters = operation.parameters.filter((parameter) => parameter.in === location);
    if (parameters.length === 0) continue;
    const nameOf = (name: string): string => (location === "header" ? name.toLowerCase() : name);
    schema[part] = {
      type: "object",
      properties: Object.fromEntries(
        parameters.map((parameter) => [nameOf(parameter.name), rewriteRefs(parameter.schema)]),
      ),
      required: parameters
        .filter((parameter) => parameter.required)
        .map(({ name }) => nameOf(name)),
    };
  }
  return schema;
}

const headerNamesOf = (contract: Contract): Map<string, string> =>
  new Map(
    [...contract.operations.values()]
      .flatMap((operation) => operation.parameters)
      .filter((parameter) => parameter.in === "header")
      .map((parameter) => [parameter.name.toLowerCase(), parameter.name]),
  );

const restoreHeaderName = (issue: ErrorObject, names: Map<string, string>): ErrorObject => {
  const restore = (name: string): string => names.get(name) ?? name;
  const [, leaf, ...rest] = issue.instancePath.split("/");
  const missing = issue.params["missingProperty"] as string | undefined;
  return {
    ...issue,
    instancePath: leaf === undefined ? "" : ["", restore(leaf), ...rest].join("/"),
    params:
      missing === undefined ? issue.params : { ...issue.params, missingProperty: restore(missing) },
  };
};

export interface RequestValidation {
  validatorCompiler: FastifySchemaCompiler<unknown>;
  precompile(operation: ContractOperation, schema: FastifySchema): void;
}

export function createRequestValidation(contract: Contract): RequestValidation {
  const bodyAjv = createContractAjv(contract, false);
  const otherAjv = createContractAjv(contract, "array");
  const headerNames = headerNamesOf(contract);

  const validatorCompiler: FastifySchemaCompiler<unknown> = ({ schema, httpPart }) => {
    const validate = (httpPart === "body" ? bodyAjv : otherAjv).compile(schema as AnySchema);
    return (data: unknown) => {
      if (validate(data)) return { value: data };
      const issues = [...(validate.errors ?? [])];
      return {
        error: (httpPart === "headers"
          ? issues.map((issue) => restoreHeaderName(issue, headerNames))
          : issues) as never,
      };
    };
  };

  const precompile = (operation: ContractOperation, schema: FastifySchema): void => {
    for (const [httpPart, partSchema] of Object.entries(schema)) {
      try {
        validatorCompiler({
          schema: partSchema,
          httpPart,
          method: operation.method.toUpperCase(),
          url: operation.path,
        });
      } catch {
        throw new ContractError(
          `the ${httpPart} schema of ${operation.operationId} cannot be compiled`,
        );
      }
    }
  };

  return { validatorCompiler, precompile };
}
