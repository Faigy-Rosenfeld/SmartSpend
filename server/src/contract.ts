import { readFileSync } from "node:fs";
import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

export const CONTRACT_URL = new URL("../../api/openapi.yaml", import.meta.url);

export type JsonObject = Record<string, unknown>;

const HTTP_METHODS = ["get", "post", "put", "patch", "delete"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export interface ContractParameter {
  name: string;
  in: "query" | "path" | "header";
  required: boolean;
  schema: JsonObject;
}

export interface ContractOperation {
  operationId: string;
  method: HttpMethod;
  path: string;
  requiresAuth: boolean;
  parameters: ContractParameter[];
  bodySchema: JsonObject | undefined;
  responses: JsonObject;
}

export interface Contract {
  document: JsonObject;
  operations: ReadonlyMap<string, ContractOperation>;
}

export class ContractError extends Error {
  constructor(
    readonly reason: string,
    readonly location: string = repositoryPath(CONTRACT_URL),
  ) {
    super(`Invalid contract (${location}): ${reason}`);
    this.name = "ContractError";
  }
}

export const formatContractError = (error: ContractError): string => error.message;

const REPOSITORY_ROOT = fileURLToPath(new URL("../../", import.meta.url));

function repositoryPath(url: URL): string {
  return relative(REPOSITORY_ROOT, fileURLToPath(url)).split(sep).join("/");
}

export const isRecord = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const unescapePointer = (part: string): string =>
  decodeURIComponent(part).replaceAll("~1", "/").replaceAll("~0", "~");

export function resolveRef(document: JsonObject, node: unknown): unknown {
  if (!isRecord(node) || typeof node["$ref"] !== "string") return node;
  const pointer = node["$ref"];
  if (!pointer.startsWith("#/")) return undefined;
  const target = pointer
    .slice(2)
    .split("/")
    .reduce<unknown>(
      (current, part) => (isRecord(current) ? current[unescapePointer(part)] : undefined),
      document,
    );
  return resolveRef(document, target);
}

const recordOrEmpty = (value: unknown): JsonObject => (isRecord(value) ? value : {});

const parseParameters = (
  document: JsonObject,
  raw: unknown,
  fail: (reason: string) => never,
): ContractParameter[] => {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return fail("parameters must be a list");
  return raw.flatMap((entry): ContractParameter[] => {
    const parameter = resolveRef(document, entry);
    if (!isRecord(parameter) || typeof parameter["name"] !== "string") {
      return fail("a parameter is not valid");
    }
    const location = parameter["in"];
    if (location !== "query" && location !== "path" && location !== "header") return [];
    return [
      {
        name: parameter["name"],
        in: location,
        required: parameter["required"] === true,
        schema: recordOrEmpty(parameter["schema"]),
      },
    ];
  });
};

const bodySchemaOf = (document: JsonObject, operation: JsonObject): JsonObject | undefined => {
  const requestBody = recordOrEmpty(resolveRef(document, operation["requestBody"]));
  const json = recordOrEmpty(recordOrEmpty(requestBody["content"])["application/json"]);
  return isRecord(json["schema"]) ? json["schema"] : undefined;
};

const requiresAuth = (security: unknown): boolean =>
  !(Array.isArray(security) && security.length === 0);

function collectOperations(document: JsonObject): Map<string, ContractOperation> {
  const operations = new Map<string, ContractOperation>();
  const fail = (reason: string): never => {
    throw new ContractError(reason);
  };
  for (const [path, item] of Object.entries(recordOrEmpty(document["paths"]))) {
    const pathItem = recordOrEmpty(item);
    const shared = parseParameters(document, pathItem["parameters"], fail);
    for (const method of HTTP_METHODS) {
      const operation = pathItem[method];
      if (!isRecord(operation)) continue;
      const operationId = operation["operationId"];
      if (typeof operationId !== "string") return fail(`${method} ${path} has no operationId`);
      if (operations.has(operationId)) return fail(`operationId ${operationId} is used twice`);
      operations.set(operationId, {
        operationId,
        method,
        path,
        requiresAuth: requiresAuth(operation["security"]),
        parameters: [...shared, ...parseParameters(document, operation["parameters"], fail)],
        bodySchema: bodySchemaOf(document, operation),
        responses: recordOrEmpty(operation["responses"]),
      });
    }
  }
  return operations;
}

export function readContract(url: URL): Contract {
  const location = repositoryPath(url);
  let text: string;
  try {
    text = readFileSync(url, "utf8");
  } catch {
    throw new ContractError("the file is missing or cannot be read", location);
  }
  let document: unknown;
  try {
    document = parse(text);
  } catch {
    throw new ContractError("the file is not valid YAML", location);
  }
  if (!isRecord(document)) throw new ContractError("the file is not an OpenAPI document", location);
  const version = document["openapi"];
  if (typeof version !== "string" || !/^3\.1\.\d+$/.test(version)) {
    throw new ContractError("openapi must be 3.1.x", location);
  }
  if (!isRecord(document["components"]) || !isRecord(document["paths"])) {
    throw new ContractError("paths and components are required", location);
  }
  return { document, operations: collectOperations(document) };
}

const cache = new Map<string, Contract>();

export function loadContract(url: URL = CONTRACT_URL): Contract {
  const cached = cache.get(url.href);
  if (cached) return cached;
  const contract = readContract(url);
  cache.set(url.href, contract);
  return contract;
}

export function getOperation(contract: Contract, operationId: string): ContractOperation {
  const operation = contract.operations.get(operationId);
  if (!operation) throw new ContractError(`operationId ${operationId} is not in the contract`);
  return operation;
}
