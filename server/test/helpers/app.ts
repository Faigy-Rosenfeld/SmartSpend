import { MongoClient } from "mongodb";
import { buildApp, type AppOptions } from "../../src/app.js";
import {
  getOperation,
  isRecord,
  resolveRef,
  type Contract,
  type ContractOperation,
  type JsonObject,
} from "../../src/contract.js";
import { contract, validatesSchema } from "./contract.js";
import { builtFile } from "./parser.js";

export const TEST_DB_NAME = "smartspend_test";
export const UNREACHABLE_URI = "mongodb://127.0.0.1:1";

export const lazyClient = (uri: string = UNREACHABLE_URI, timeoutMs = 300): MongoClient =>
  new MongoClient(uri, { serverSelectionTimeoutMS: timeoutMs });

export type TestAppOptions = Partial<AppOptions>;
export type TestApp = ReturnType<typeof buildApp>;

const recordOrEmpty = (value: unknown): JsonObject => (isRecord(value) ? value : {});

function findResponseSchema(
  contract: Contract,
  operation: ContractOperation,
  status: number,
): JsonObject | undefined {
  const response = recordOrEmpty(
    resolveRef(contract.document, operation.responses[String(status)]),
  );
  const json = recordOrEmpty(recordOrEmpty(response["content"])["application/json"]);
  return isRecord(json["schema"]) ? json["schema"] : undefined;
}

const NO_BODY_STATUSES = new Set([204, 304]);

function responseMismatch(
  operationId: string,
  status: number,
  payload: unknown,
  contentType: unknown,
): string | undefined {
  const operation = getOperation(contract, operationId);
  if (!(String(status) in operation.responses))
    return `${operationId} ${status} is not in the contract`;
  if (NO_BODY_STATUSES.has(status)) {
    return payload ? `${operationId} ${status} must have no body` : undefined;
  }
  if (typeof contentType !== "string" || !contentType.startsWith("application/json"))
    return undefined;
  const schema = findResponseSchema(contract, operation, status);
  if (!schema) return `${operationId} ${status} has no JSON schema in the contract`;
  const body: unknown = JSON.parse(String(payload));
  return validatesSchema(schema, body)
    ? undefined
    : `${operationId} ${status} does not match the contract`;
}

export function buildTestApp(options: TestAppOptions = {}) {
  const mismatches: string[] = [];
  const app = buildApp({
    logLevel: "silent",
    mongoClient: lazyClient(),
    dbName: TEST_DB_NAME,
    parserEntry: builtFile("import/parser-child.js"),
    ...options,
  });
  app.addHook("onSend", (request, reply, payload, done) => {
    const { operationId } = request.routeOptions.config;
    if (operationId) {
      const problem = responseMismatch(
        operationId,
        reply.statusCode,
        payload,
        reply.getHeader("content-type"),
      );
      if (problem) mismatches.push(problem);
    }
    done(null, payload);
  });
  return Object.assign(app, { responseMismatches: mismatches });
}

export function appRegistry() {
  const apps: ReturnType<typeof buildTestApp>[] = [];
  return {
    create(options: TestAppOptions = {}) {
      const app = buildTestApp(options);
      apps.push(app);
      return app;
    },
    async ready(options: TestAppOptions = {}) {
      const app = this.create(options);
      await app.ready();
      return app;
    },
    closeAll: async () => {
      const closing = apps.splice(0);
      await Promise.all(closing.map((app) => app.close()));
      const mismatches = closing.flatMap((app) => app.responseMismatches);
      if (mismatches.length > 0)
        throw new Error(`Response contract mismatch: ${mismatches.join("; ")}`);
    },
  };
}
