import type { FastifySchema, HTTPMethods, onRequestAsyncHookHandler } from "fastify";
import { API_PREFIX } from "./api-prefix.js";
import { getOperation, type Contract } from "./contract.js";
import { normalizationHook } from "./normalization.js";
import { buildRequestSchema, type RequestValidation } from "./request-validation.js";

declare module "fastify" {
  interface FastifyContextConfig {
    operationId?: string;
  }
}

export interface ContractRouteOptions {
  method: HTTPMethods;
  url: string;
  schema: FastifySchema;
  config: { operationId: string };
  onRequest?: onRequestAsyncHookHandler;
  preValidation?: NonNullable<ReturnType<typeof normalizationHook>>;
}

export type ContractRoute = (operationId: string) => ContractRouteOptions;

const toFastifyUrl = (path: string): string =>
  path.slice(API_PREFIX.length).replace(/\{([^}]+)\}/g, ":$1");

export function createContractRoute(
  contract: Contract,
  validation: RequestValidation,
  authenticate: onRequestAsyncHookHandler,
): ContractRoute {
  return (operationId) => {
    const operation = getOperation(contract, operationId);
    const schema = buildRequestSchema(operation);
    validation.precompile(operation, schema);
    const preValidation = normalizationHook(operationId);
    return {
      method: operation.method.toUpperCase(),
      url: toFastifyUrl(operation.path),
      schema,
      config: { operationId },
      ...(operation.requiresAuth ? { onRequest: authenticate } : {}),
      ...(preValidation ? { preValidation } : {}),
    };
  };
}
