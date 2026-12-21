import i18n from "../i18n";
import type { components } from "./schema";

export type ErrorCode = components["schemas"]["ErrorCode"];
export type ErrorEnvelope = components["schemas"]["Error"];
export type ErrorDetail = components["schemas"]["ErrorDetail"];

// Used when the failure carries no usable envelope (network error, proxy 502, empty body).
export const GENERIC_CODE = "GENERIC";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string, // an ErrorCode, or any code a newer server sends
    readonly details: ErrorDetail[],
    developerMessage: string,
  ) {
    super(developerMessage);
    this.name = "ApiError";
  }
}

// ADR-0027 §2: the token lives in memory only, in this one variable.
let token: string | null = null;

export function setToken(value: string): void {
  token = value;
}

export function clearToken(): void {
  token = null;
}

// Per-code Hebrew texts arrive with the screens (S1-38); every error maps to the generic one now.
export function errorMessage(error: unknown): string {
  void error;
  return i18n.t("errorGeneric");
}

function isEnvelope(body: unknown): body is ErrorEnvelope {
  if (typeof body !== "object" || body === null) return false;
  const { code, message } = body as Record<string, unknown>;
  return typeof code === "string" && typeof message === "string";
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  if (isEnvelope(body)) {
    return new ApiError(
      response.status,
      body.code,
      Array.isArray(body.details) ? body.details : [],
      body.message,
    );
  }
  return new ApiError(response.status, GENERIC_CODE, [], `HTTP ${response.status}`);
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, GENERIC_CODE, [], "Network error");
  }
  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text === "" ? undefined : JSON.parse(text)) as T;
}
