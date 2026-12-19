import type { FastifyRequest, RouteOptions } from "fastify";
import { requireAuth } from "../auth/authenticate.js";
import type { ContractRoute } from "../contract-route.js";
import type { TransactionQuery, TransactionService } from "./service.js";

export interface TransactionRoutesDeps {
  service: TransactionService;
  contractRoute: ContractRoute;
}

const userIdOf = (request: FastifyRequest) => requireAuth(request).user._id;

export function transactionRoutes({
  service,
  contractRoute,
}: TransactionRoutesDeps): RouteOptions[] {
  return [
    {
      ...contractRoute("listTransactions"),
      handler: (request) => service.list(userIdOf(request), request.query as TransactionQuery),
    },
    {
      ...contractRoute("correctTransactionCategory"),
      handler: (request) =>
        service.correct(
          userIdOf(request),
          (request.params as { id: string }).id,
          (request.body as { categoryId: string }).categoryId,
        ),
    },
  ];
}
