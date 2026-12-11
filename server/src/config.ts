export const NODE_ENVS = ["development", "test", "production"] as const;
export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

export type NodeEnv = (typeof NODE_ENVS)[number];
export type LogLevel = (typeof LOG_LEVELS)[number];

export interface Config {
  nodeEnv: NodeEnv;
  host: string;
  port: number;
  mongodbUri: string;
  mongodbDbName: string;
  logLevel: LogLevel;
}

export class ConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Invalid configuration: ${problems.join("; ")}`);
    this.name = "ConfigError";
  }
}

export const formatConfigError = (error: ConfigError): string =>
  ["Invalid configuration:", ...error.problems.map((p) => `- ${p}`)].join("\n");

type Env = Record<string, string | undefined>;

interface Field<T> {
  name: string;
  rule: string;
  fallback?: T;
  parse: (raw: string) => T | undefined;
}

const oneOf =
  <T extends string>(allowed: readonly T[]) =>
  (raw: string): T | undefined =>
    allowed.find((item) => item === raw);

const port = (raw: string): number | undefined => {
  const value = /^\d+$/.test(raw) ? Number(raw) : 0;
  return value >= 1 && value <= 65535 ? value : undefined;
};

const matching =
  (pattern: RegExp) =>
  (raw: string): string | undefined =>
    pattern.test(raw) ? raw : undefined;

const FIELDS = {
  nodeEnv: {
    name: "NODE_ENV",
    rule: `one of ${NODE_ENVS.join(", ")}`,
    fallback: "development" as const,
    parse: oneOf(NODE_ENVS),
  },
  host: {
    name: "HOST",
    rule: "a host without spaces",
    fallback: "127.0.0.1",
    parse: matching(/^\S+$/),
  },
  port: { name: "PORT", rule: "an integer from 1 to 65535", fallback: 3000, parse: port },
  mongodbUri: {
    name: "MONGODB_URI",
    rule: "required, starting with mongodb:// or mongodb+srv://",
    parse: matching(/^mongodb(\+srv)?:\/\/\S+$/),
  },
  mongodbDbName: {
    name: "MONGODB_DB_NAME",
    rule: "1 to 63 characters from A-Z, a-z, 0-9, _ and -",
    fallback: "smartspend",
    parse: matching(/^[A-Za-z0-9_-]{1,63}$/),
  },
  logLevel: {
    name: "LOG_LEVEL",
    rule: `one of ${LOG_LEVELS.join(", ")}`,
    parse: oneOf(LOG_LEVELS),
  },
} satisfies Record<keyof Config, Field<unknown>>;

export function loadConfig(env: Env = process.env): Config {
  const problems: string[] = [];

  const read = <T>(field: Field<T>, fallback: T | undefined = field.fallback): T => {
    const raw = env[field.name];
    if (raw === undefined && fallback !== undefined) return fallback;
    const value = raw === undefined ? undefined : field.parse(raw);
    if (value === undefined) problems.push(`${field.name} must be ${field.rule}`);
    return value as T;
  };

  const nodeEnv = read<NodeEnv>(FIELDS.nodeEnv);
  const config: Config = {
    nodeEnv,
    host: read(FIELDS.host),
    port: read(FIELDS.port),
    mongodbUri: read(FIELDS.mongodbUri),
    mongodbDbName: read(FIELDS.mongodbDbName),
    logLevel: read<LogLevel>(FIELDS.logLevel, nodeEnv === "test" ? "silent" : "info"),
  };

  if (problems.length > 0) throw new ConfigError(problems);
  return config;
}
