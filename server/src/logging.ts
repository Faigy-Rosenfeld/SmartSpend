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
  "note",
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

const isPlainObject = (value: unknown): value is Loose => {
  if (typeof value !== "object" || value === null) return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
};

const reduceObject = (value: unknown, reduce: (object: object) => Loose): Loose =>
  typeof value !== "object" || value === null || isPlainObject(value)
    ? (value as Loose)
    : reduce(value);

const serializeRequest = (req: unknown): Loose =>
  reduceObject(req, (object) => {
    const { method, url } = object as { method?: string; url?: string };
    return { method, url: stripQuery(url ?? "") };
  });

const serializeResponse = (res: unknown): Loose =>
  reduceObject(res, (object) => ({ statusCode: (object as { statusCode?: unknown }).statusCode }));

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
