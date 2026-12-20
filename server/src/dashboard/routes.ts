import type { FastifyRequest, RouteOptions } from "fastify";
import { requireAuth } from "../auth/authenticate.js";
import type { ContractRoute } from "../contract-route.js";
import type { DashboardService } from "./service.js";

export interface DashboardRoutesDeps {
  service: DashboardService;
  contractRoute: ContractRoute;
}

const userIdOf = (request: FastifyRequest) => requireAuth(request).user._id;

export function dashboardRoutes({ service, contractRoute }: DashboardRoutesDeps): RouteOptions[] {
  return [
    {
      ...contractRoute("getDashboard"),
      handler: (request) =>
        service.get(userIdOf(request), (request.query as { month?: string }).month),
    },
  ];
}
