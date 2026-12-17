import { createHash, randomBytes } from "node:crypto";

export const TOKEN_BYTES = 32;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const generateToken = (): string => randomBytes(TOKEN_BYTES).toString("base64url");

export const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

const isWellFormedToken = (token: string): boolean => TOKEN_PATTERN.test(token);

export function readBearerToken(header: string | undefined): string | undefined {
  const match = /^Bearer (\S+)$/i.exec(header ?? "");
  const token = match?.[1];
  return token !== undefined && isWellFormedToken(token) ? token : undefined;
}
