import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import { clientIp, createRateLimiter, type LimitRule } from "../rate-limit.js";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

const emailOf = (request: FastifyRequest): string => (request.body as { email: string }).email;

const REGISTER_RULES: readonly LimitRule[] = [
  { max: 5, windowMs: HOUR_MS, key: (request) => `register:ip:${clientIp(request)}` },
];

const LOGIN_RULES: readonly LimitRule[] = [
  { max: 20, windowMs: MINUTE_MS, key: (request) => `login:ip:${clientIp(request)}` },
  {
    max: 5,
    windowMs: MINUTE_MS,
    key: (request) => `login:ip-email:${clientIp(request)}:${emailOf(request)}`,
  },
];

export interface AuthRateLimiters {
  register: preHandlerAsyncHookHandler;
  login: preHandlerAsyncHookHandler;
}

export const createAuthRateLimiters = (app: FastifyInstance): AuthRateLimiters => ({
  register: createRateLimiter(app, REGISTER_RULES),
  login: createRateLimiter(app, LOGIN_RULES),
});
