import { createContractAjv, rewriteRefs } from "../../src/request-validation.js";
import { loadContract, type JsonObject } from "../../src/contract.js";

export const contract = loadContract();

const ajv = createContractAjv(contract, false);

export function validatesAgainst(schemaName: string, body: unknown): boolean {
  return ajv.validate(`contract#/components/schemas/${schemaName}`, body);
}

export function validatesSchema(schema: JsonObject, body: unknown): boolean {
  return ajv.validate(rewriteRefs(schema) as JsonObject, body);
}
