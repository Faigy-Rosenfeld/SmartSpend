import type { FastifyInstance } from "fastify";

export const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"] as const;

interface SignalSource {
  once(signal: (typeof SHUTDOWN_SIGNALS)[number], listener: () => void): unknown;
}

export function registerShutdown(
  app: FastifyInstance,
  source: SignalSource = process,
  onFailure: () => void = () => {
    process.exitCode = 1;
  },
): void {
  for (const signal of SHUTDOWN_SIGNALS) {
    source.once(signal, () => {
      app.log.info({ signal }, "shutting down");
      app.close().catch((error: unknown) => {
        app.log.error(
          { errorClass: error instanceof Error ? error.name : "unknown" },
          "shutdown failed",
        );
        onFailure();
      });
    });
  }
}
