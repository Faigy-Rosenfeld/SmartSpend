import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  MongoClientClosedError,
  MongoNetworkError,
  MongoNotConnectedError,
  MongoOperationTimeoutError,
  MongoServerSelectionError,
  MongoTopologyClosedError,
} from "mongodb";

export type ErrorCode =
  "VALIDATION_FAILED" | "NOT_FOUND" | "RATE_LIMITED" | "INTERNAL_ERROR" | "SERVICE_UNAVAILABLE";

export type ErrorDetailCode =
  | "REQUIRED"
  | "INVALID_FORMAT"
  | "TOO_SHORT"
  | "TOO_LONG"
  | "OUT_OF_RANGE"
  | "INVALID_VALUE"
  | "UNKNOWN_FIELD";

export interface ErrorDetail {
  field: string;
  code: ErrorDetailCode;
  message?: string;
}

export interface ErrorEnvelope {
  code: ErrorCode;
  message: string;
  details: ErrorDetail[];
}

const MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_FAILED: "The request is not valid.",
  NOT_FOUND: "Resource not found.",
  RATE_LIMITED: "Too many requests.",
  INTERNAL_ERROR: "Internal server error.",
  SERVICE_UNAVAILABLE: "Service temporarily unavailable.",
};

export const buildEnvelope = (code: ErrorCode, details: ErrorDetail[] = []): ErrorEnvelope => ({
  code,
  message: MESSAGES[code],
  details,
});

export interface AppErrorOptions {
  status: number;
  code: ErrorCode;
  details?: ErrorDetail[];
  retryAfter?: number;
}

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: ErrorDetail[];
  readonly retryAfter: number | undefined;

  constructor(options: AppErrorOptions) {
    super(options.code);
    this.name = "AppError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details ?? [];
    this.retryAfter = options.retryAfter;
  }
}

interface AjvIssue {
  keyword: string;
  instancePath: string;
  params: { missingProperty?: string; additionalProperty?: string };
}

const KEYWORD_DETAIL_CODES: Record<string, ErrorDetailCode> = {
  required: "REQUIRED",
  additionalProperties: "UNKNOWN_FIELD",
  minLength: "TOO_SHORT",
  maxLength: "TOO_LONG",
  minimum: "OUT_OF_RANGE",
  maximum: "OUT_OF_RANGE",
  exclusiveMinimum: "OUT_OF_RANGE",
  exclusiveMaximum: "OUT_OF_RANGE",
  enum: "INVALID_VALUE",
  const: "INVALID_VALUE",
};

const toDetail = (issue: AjvIssue): ErrorDetail => {
  const path = issue.instancePath.split("/").filter(Boolean);
  const leaf = issue.params.missingProperty ?? issue.params.additionalProperty;
  return {
    field: (leaf === undefined ? path : [...path, leaf]).join("."),
    code: KEYWORD_DETAIL_CODES[issue.keyword] ?? "INVALID_FORMAT",
  };
};

const CONTENT_TYPE_DETAIL: ErrorDetail = { field: "Content-Type", code: "INVALID_VALUE" };

const BAD_REQUEST_DETAILS: Record<string, ErrorDetail[]> = {
  FST_ERR_CTP_INVALID_MEDIA_TYPE: [CONTENT_TYPE_DETAIL],
  FST_ERR_CTP_INVALID_CONTENT_TYPE: [CONTENT_TYPE_DETAIL],
  FST_ERR_CTP_INVALID_JSON_BODY: [],
  FST_ERR_CTP_EMPTY_JSON_BODY: [],
  FST_ERR_CTP_BODY_TOO_LARGE: [],
  FST_ERR_CTP_INVALID_CONTENT_LENGTH: [],
  FST_ERR_BAD_URL: [],
};

const isDatabaseUnavailable = (error: unknown): boolean =>
  error instanceof MongoServerSelectionError ||
  error instanceof MongoNetworkError ||
  error instanceof MongoNotConnectedError ||
  error instanceof MongoOperationTimeoutError ||
  error instanceof MongoTopologyClosedError ||
  error instanceof MongoClientClosedError;

interface Mapped {
  status: number;
  envelope: ErrorEnvelope;
  retryAfter?: number;
}

const mapError = (error: unknown): Mapped => {
  if (!(error instanceof Error)) {
    return { status: 500, envelope: buildEnvelope("INTERNAL_ERROR") };
  }
  if (error instanceof AppError) {
    const mapped: Mapped = {
      status: error.status,
      envelope: buildEnvelope(error.code, error.details),
    };
    if (error.retryAfter !== undefined) mapped.retryAfter = error.retryAfter;
    return mapped;
  }
  const { validation } = error as FastifyError;
  const validationIssues = validation as AjvIssue[] | undefined;
  if (validationIssues) {
    return {
      status: 400,
      envelope: buildEnvelope("VALIDATION_FAILED", validationIssues.map(toDetail)),
    };
  }
  const badRequest = BAD_REQUEST_DETAILS[(error as FastifyError).code];
  if (badRequest) {
    return { status: 400, envelope: buildEnvelope("VALIDATION_FAILED", badRequest) };
  }
  if (isDatabaseUnavailable(error)) {
    return { status: 503, envelope: buildEnvelope("SERVICE_UNAVAILABLE") };
  }
  return { status: 500, envelope: buildEnvelope("INTERNAL_ERROR") };
};

const stackFrames = (error: Error): string[] => {
  const header = `${error.name}: ${error.message}`;
  const stack = error.stack ?? "";
  const body = stack.startsWith(header) ? stack.slice(header.length) : stack;
  return body.split("\n").filter((line) => /^\s+at /.test(line));
};

const logServerError = (request: FastifyRequest, error: unknown): void => {
  const fields =
    error instanceof Error
      ? {
          errorClass: error.name,
          errorCode: (error as { code?: string }).code,
          frames: stackFrames(error),
        }
      : { errorClass: "unknown", frames: [] };
  request.log.error(fields, "request failed");
};

export function frameworkErrorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  respondWithError(error, request, reply);
}

function respondWithError(error: unknown, request: FastifyRequest, reply: FastifyReply) {
  const { status, envelope, retryAfter } = mapError(error);
  if (status >= 500) logServerError(request, error);
  if (retryAfter !== undefined) void reply.header("Retry-After", String(Math.ceil(retryAfter)));
  return reply.code(status).send(envelope);
}

export function registerErrorHandlers(app: FastifyInstance): void {
  app.setErrorHandler((error: unknown, request, reply) => respondWithError(error, request, reply));
  app.setNotFoundHandler((_request, reply) => reply.code(404).send(buildEnvelope("NOT_FOUND")));
}
