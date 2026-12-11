import type { FastifyServerOptions } from "fastify";
import type { Writable } from "node:stream";
import type { LogLevel } from "./config.js";

export const REDACTED = "[Redacted]";

export const REDACTED_KEYS = [
  "password",
  "token",
  "description",
  "email",
  "displayName",
  "file",
  "fileContent",
] as const;

export const REDACT_PATHS: readonly string[] = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
  ...REDACTED_KEYS.flatMap((key) => [
    key,
    `*.${key}`,
    `body.${key}`,
    `body.*.${key}`,
    `req.body.${key}`,
    `req.body.*.${key}`,
  ]),
];

export const stripQuery = (url: string): string => url.split("?")[0] ?? url;

type Loose = Record<string, unknown>;

const isFastifyObject = (value: object): boolean => "raw" in value;

const serializeRequest = (req: { method?: string; url?: string }): Loose =>
  isFastifyObject(req) ? { method: req.method, url: stripQuery(req.url ?? "") } : req;

const serializeResponse = (res: { statusCode?: number | string }): Loose =>
  isFastifyObject(res) ? { statusCode: res.statusCode } : res;

export function buildLoggerOptions(
  level: LogLevel,
  stream?: Writable,
): NonNullable<FastifyServerOptions["logger"]> {
  return {
    level,
    redact: { paths: [...REDACT_PATHS], censor: REDACTED },
    serializers: { req: serializeRequest, res: serializeResponse },
    ...(stream ? { stream } : {}),
  };
}
