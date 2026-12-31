import type { FastifyInstance } from "fastify";

export const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"] as const;

export const SHUTDOWN_MAX_MS = 10_000;

interface SignalSource {
  once(signal: (typeof SHUTDOWN_SIGNALS)[number], listener: () => void): unknown;
}

export function registerShutdown(
  app: FastifyInstance,
  source: SignalSource = process,
  onFailure: () => void = () => {
    process.exitCode = 1;
  },
  maxMs: number = SHUTDOWN_MAX_MS,
): void {
  for (const signal of SHUTDOWN_SIGNALS) {
    source.once(signal, () => {
      app.log.info({ signal }, "shutting down");
      app.server.keepAliveTimeout = 1;
      const deadline = setTimeout(() => app.server.closeAllConnections(), maxMs);
      app
        .close()
        .catch((error: unknown) => {
          app.log.error(
            { errorClass: error instanceof Error ? error.name : "unknown" },
            "shutdown failed",
          );
          onFailure();
        })
        .finally(() => clearTimeout(deadline));
    });
  }
}
