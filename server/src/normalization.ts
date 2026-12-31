import type { preValidationHookHandler } from "fastify";
import { isRecord } from "./contract.js";

type Normalizer = (value: string) => string;

const trim: Normalizer = (value) => value.trim();
const trimAndLowercase: Normalizer = (value) => value.trim().toLowerCase();

export const NORMALIZERS: Readonly<Record<string, Readonly<Record<string, Normalizer>>>> = {
  register: { email: trimAndLowercase, displayName: trim },
  login: { email: trimAndLowercase },
  updateMe: { displayName: trim },
  createCategory: { name: trim },
  updateCategory: { name: trim },
  createImportSource: { name: trim },
  correctTransactionCategory: { note: trim },
};

export function normalizationHook(operationId: string): preValidationHookHandler | undefined {
  const fields = NORMALIZERS[operationId];
  if (!fields) return undefined;
  return (request, _reply, done) => {
    const { body } = request;
    if (isRecord(body)) {
      for (const [field, normalize] of Object.entries(fields)) {
        const value = body[field];
        if (typeof value === "string") body[field] = normalize(value);
      }
    }
    done();
  };
}
