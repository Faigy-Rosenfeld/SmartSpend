import type { FastifyInstance, FastifyRequest, RouteOptions } from "fastify";
import type { ContractRoute } from "../contract-route.js";
import { requireAuth } from "./authenticate.js";
import { checkRegistrationRules } from "./credential-rules.js";
import { createAuthRateLimiters } from "./rate-limits.js";
import type { AuthService, LoginInput, ProfileChanges, RegisterInput } from "./service.js";
import { toUserView } from "./service.js";
import type { SessionService } from "./sessions.js";

export interface AuthRoutesDeps {
  app: FastifyInstance;
  service: AuthService;
  sessions: SessionService;
  contractRoute: ContractRoute;
}

const bodyOf = <T>(request: FastifyRequest): T => request.body as T;

export function authRoutes(deps: AuthRoutesDeps): RouteOptions[] {
  const { app, service, sessions, contractRoute } = deps;
  const limiters = createAuthRateLimiters(app);

  return [
    {
      ...contractRoute("register"),
      preHandler: [
        (request, _reply, done) => {
          checkRegistrationRules(bodyOf<RegisterInput>(request));
          done();
        },
        limiters.register,
      ],
      handler: async (request, reply) =>
        reply.code(201).send(await service.register(bodyOf<RegisterInput>(request))),
    },
    {
      ...contractRoute("login"),
      preHandler: limiters.login,
      handler: async (request) => service.login(bodyOf<LoginInput>(request)),
    },
    {
      ...contractRoute("logout"),
      handler: async (request, reply) => {
        const { user, sessionId } = requireAuth(request);
        await sessions.remove(user._id, sessionId);
        return reply.code(204).send();
      },
    },
    {
      ...contractRoute("getMe"),
      handler: (request) => toUserView(requireAuth(request).user),
    },
    {
      ...contractRoute("updateMe"),
      handler: async (request) =>
        service.updateProfile(requireAuth(request).user._id, bodyOf<ProfileChanges>(request)),
    },
  ];
}
