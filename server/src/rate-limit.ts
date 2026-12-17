import rateLimit, { normalizeIP } from "@fastify/rate-limit";
import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import { AppError } from "./errors.js";

export const IP_SUBNET_BITS = 64;

export interface LimitRule {
  max: number;
  windowMs: number;
  key: (request: FastifyRequest) => string;
}

export const registerRateLimit = (app: FastifyInstance): void => {
  app.register(rateLimit, { global: false });
};

export const clientIp = (request: FastifyRequest): string =>
  normalizeIP(request.ip, IP_SUBNET_BITS);

type Checker = ReturnType<FastifyInstance["createRateLimit"]>;

export function createRateLimiter(
  app: FastifyInstance,
  rules: readonly LimitRule[],
): preHandlerAsyncHookHandler {
  let checkers: Checker[] | undefined;
  return async (request) => {
    checkers ??= rules.map((rule) =>
      app.createRateLimit({ max: rule.max, timeWindow: rule.windowMs, keyGenerator: rule.key }),
    );
    const exceeded: number[] = [];
    for (const check of checkers) {
      const result = await check(request);
      if (!result.isAllowed && result.isExceeded) exceeded.push(result.ttlInSeconds);
    }
    if (exceeded.length > 0) {
      throw new AppError({ status: 429, code: "RATE_LIMITED", retryAfter: Math.max(...exceeded) });
    }
  };
}
