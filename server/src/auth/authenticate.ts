import type { FastifyRequest, onRequestAsyncHookHandler } from "fastify";
import { AppError } from "../errors.js";
import type { AuthContext, SessionService } from "./sessions.js";
import { readBearerToken } from "./tokens.js";

declare module "fastify" {
  interface FastifyRequest {
    auth: AuthContext | null;
  }
}

const unauthenticated = (): AppError => new AppError({ status: 401, code: "AUTH_UNAUTHENTICATED" });

export function createAuthenticate(sessions: SessionService): onRequestAsyncHookHandler {
  return async (request) => {
    const token = readBearerToken(request.headers.authorization);
    if (token === undefined) throw unauthenticated();
    const context = await sessions.authenticate(token);
    if (!context) throw unauthenticated();
    request.auth = context;
  };
}

export function requireAuth(request: FastifyRequest): AuthContext {
  if (!request.auth) throw unauthenticated();
  return request.auth;
}
