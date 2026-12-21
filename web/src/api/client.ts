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
    readonly retryAfterSeconds?: number, // Retry-After as a positive integer, else undefined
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

export function hasToken(): boolean {
  return token !== null;
}

// Called when a 401 ended the session (AC-A9); the session state of the app listens.
let sessionExpiredListener: (() => void) | null = null;

export function onSessionExpired(listener: (() => void) | null): void {
  sessionExpiredListener = listener;
}

// The Hebrew text for an error, chosen by its code; the server message text is never shown.
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return i18n.t("errorGeneric");
  if (error.status === 0) return i18n.t("errorNetwork");
  switch (error.code) {
    case "VALIDATION_FAILED":
      return i18n.t("errorValidation");
    case "AUTH_UNAUTHENTICATED":
      return i18n.t("errorUnauthenticated");
    case "AUTH_INVALID_CREDENTIALS":
      return i18n.t("errorInvalidCredentials");
    case "EMAIL_ALREADY_REGISTERED":
      return i18n.t("errorEmailTaken");
    case "RATE_LIMITED":
      return error.retryAfterSeconds === undefined
        ? i18n.t("errorRateLimited")
        : i18n.t("errorRateLimitedSeconds", { seconds: error.retryAfterSeconds });
    case "IMPORT_FILE_TOO_LARGE":
      return i18n.t("importErrorFileTooLarge");
    case "IMPORT_TOO_MANY_ROWS":
      return i18n.t("importErrorTooManyRows");
    case "IMPORT_UNSUPPORTED_TEMPLATE":
      return i18n.t("importErrorUnsupportedTemplate");
    case "IMPORT_MACRO_ENABLED_FILE":
      return i18n.t("importErrorMacroFile");
    case "IMPORT_FILE_UNREADABLE":
      return i18n.t("importErrorFileUnreadable");
    case "IMPORT_SOURCE_NOT_FOUND":
      return i18n.t("importErrorSourceNotFound");
    case "IMPORT_SOURCE_NAME_TAKEN":
      return i18n.t("importErrorSourceNameTaken");
    case "IMPORT_SOURCE_LIMIT_REACHED":
      return i18n.t("importErrorSourceLimitReached");
    case "IMPORT_NOT_FOUND":
      return i18n.t("importErrorNotFound");
    case "IMPORT_NOT_PENDING":
      return i18n.t("importErrorNotPending");
    case "IMPORT_EXPIRED":
      return i18n.t("importErrorExpired");
    case "INTERNAL_ERROR":
      return i18n.t("errorInternal");
    case "SERVICE_UNAVAILABLE":
      return i18n.t("errorServiceUnavailable");
    case "APP_UPDATE_REQUIRED":
      return i18n.t("errorAppUpdateRequired");
    default:
      return i18n.t("errorGeneric");
  }
}

function isEnvelope(body: unknown): body is ErrorEnvelope {
  if (typeof body !== "object" || body === null) return false;
  const { code, message } = body as Record<string, unknown>;
  return typeof code === "string" && typeof message === "string";
}

function parseRetryAfter(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value.trim())) return undefined;
  const seconds = Number(value);
  return seconds > 0 ? seconds : undefined;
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
      parseRetryAfter(response.headers.get("Retry-After")),
    );
  }
  return new ApiError(response.status, GENERIC_CODE, [], `HTTP ${response.status}`);
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const sentToken = token;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (sentToken !== null) headers.Authorization = `Bearer ${sentToken}`;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers,
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, GENERIC_CODE, [], "Network error");
  }
  if (!response.ok) {
    const error = await toApiError(response);
    // A 401 ends the session only when it answers the token that is still current: not a late
    // answer for an old token, not a logout call, not a call that sent no token (AC-A9).
    const expired =
      response.status === 401 &&
      error.code === "AUTH_UNAUTHENTICATED" &&
      sentToken !== null &&
      token === sentToken &&
      path !== "/auth/logout";
    if (expired) {
      token = null;
      sessionExpiredListener?.();
    }
    throw error;
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  if (text === "") return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(response.status, GENERIC_CODE, [], `HTTP ${response.status}`);
  }
}
