import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { registerShutdown } from "../src/shutdown.js";

describe("AC-2 graceful shutdown", () => {
  it.each(["SIGINT", "SIGTERM"])("calls app.close() on %s", async (signal) => {
    const app = buildApp({ logLevel: "silent" });
    const close = vi.spyOn(app, "close");
    const source = new EventEmitter();
    registerShutdown(app, source);

    source.emit(signal);

    expect(close).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(close).toHaveReturned());
  });

  it("reports a failed close", async () => {
    const app = buildApp({ logLevel: "silent" });
    vi.spyOn(app, "close").mockRejectedValue(new Error("SYNTHETIC_FAILURE"));
    const onFailure = vi.fn();
    const source = new EventEmitter();
    registerShutdown(app, source, onFailure);

    source.emit("SIGTERM");

    await vi.waitFor(() => expect(onFailure).toHaveBeenCalledTimes(1));
  });
});
