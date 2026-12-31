import { EventEmitter, once } from "node:events";
import { connect, type AddressInfo, type Socket } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildTestApp, lazyClient, type TestApp } from "./helpers/app.js";
import { registerShutdown, SHUTDOWN_MAX_MS } from "../src/shutdown.js";

describe("AC-2 graceful shutdown", () => {
  it.each(["SIGINT", "SIGTERM"])("calls app.close() on %s", async (signal) => {
    const app = buildTestApp();
    const close = vi.spyOn(app, "close");
    const source = new EventEmitter();
    registerShutdown(app, source);

    source.emit(signal);

    expect(close).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(close).toHaveReturned());
  });

  it("reports a failed close", async () => {
    const app = buildTestApp();
    vi.spyOn(app, "close").mockRejectedValue(new Error("SYNTHETIC_FAILURE"));
    const onFailure = vi.fn();
    const source = new EventEmitter();
    registerShutdown(app, source, onFailure);

    source.emit("SIGTERM");

    await vi.waitFor(() => expect(onFailure).toHaveBeenCalledTimes(1));
  });
});

describe("S1-25 bounded shutdown", () => {
  const sockets: Socket[] = [];
  const releases: (() => void)[] = [];
  const apps: TestApp[] = [];

  afterEach(async () => {
    vi.useRealTimers();
    for (const release of releases.splice(0)) release();
    for (const socket of sockets.splice(0)) socket.destroy();
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  function hold(): Promise<void> {
    return new Promise((resolve) => releases.push(resolve));
  }

  async function startServer(maxMs?: number) {
    const events: string[] = [];
    const mongoClient = lazyClient();
    vi.spyOn(mongoClient, "close").mockImplementation(() => {
      events.push("database closed");
      return Promise.resolve();
    });
    const app = buildTestApp({ mongoClient });
    apps.push(app);
    const held = hold();
    app.get("/held", () => held.then(() => ({ answer: "SYNTHETIC_ANSWER" })));
    app.post("/upload", () => ({}));
    await app.listen({ host: "127.0.0.1", port: 0 });
    app.server.once("close", () => events.push("http closed"));
    const close = vi.spyOn(app, "close");
    const source = new EventEmitter();
    registerShutdown(app, source, undefined, maxMs);

    async function send(request: string) {
      const arrived = once(app.server, "request");
      const socket = connect((app.server.address() as AddressInfo).port, "127.0.0.1");
      sockets.push(socket);
      let received = "";
      socket.setEncoding("utf8");
      socket.on("data", (chunk) => (received += String(chunk)));
      socket.on("error", () => {});
      const closed = new Promise<string>((resolve) => socket.on("close", () => resolve(received)));
      socket.write(request);
      await arrived;
      return { closed };
    }

    async function shutDown(whileClosing: () => void = () => {}) {
      const startedAt = performance.now();
      source.emit("SIGTERM");
      await vi.waitFor(() => expect(app.server.listening).toBe(false));
      whileClosing();
      await close.mock.results[0]?.value;
      return performance.now() - startedAt;
    }

    return { events, send, shutDown, release: () => releases.forEach((release) => release()) };
  }

  const heldRequest = "GET /held HTTP/1.1\r\nHost: localhost\r\n\r\n";
  const stalledRequest =
    "POST /upload HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\n" +
    "Content-Length: 100\r\n\r\n{";

  it("answers an in-flight keep-alive request and closes in under 3 s", async () => {
    const server = await startServer();
    const { closed } = await server.send(heldRequest);

    const elapsed = await server.shutDown(server.release);

    expect(elapsed).toBeLessThan(3000);
    const response = await closed;
    expect(response).toContain("200 OK");
    expect(response).toContain('{"answer":"SYNTHETIC_ANSWER"}');
    expect(server.events).toEqual(["http closed", "database closed"]);
  }, 15_000);

  it("cuts a request whose body never finishes at the bound", async () => {
    const server = await startServer(300);
    const { closed } = await server.send(stalledRequest);

    const elapsed = await server.shutDown();

    expect(elapsed).toBeLessThan(2000);
    expect(await closed).toBe("");
    expect(server.events).toEqual(["http closed", "database closed"]);
  });

  it("cuts a request whose handler runs longer than the bound", async () => {
    const server = await startServer(300);
    const { closed } = await server.send(heldRequest);

    const elapsed = await server.shutDown();

    expect(elapsed).toBeGreaterThanOrEqual(250);
    expect(elapsed).toBeLessThan(2000);
    expect(await closed).toBe("");
  });

  async function signalWithFakeTimers(closeUntil?: Promise<void>) {
    const app = buildTestApp();
    apps.push(app);
    if (closeUntil) app.addHook("preClose", () => closeUntil);
    await app.ready();
    const closeAll = vi.spyOn(app.server, "closeAllConnections");
    const close = vi.spyOn(app, "close");
    const source = new EventEmitter();
    registerShutdown(app, source);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    source.emit("SIGTERM");
    return { close, closeAll };
  }

  it("bounds the shutdown at 10 s by default", async () => {
    const { closeAll } = await signalWithFakeTimers(hold());

    expect(SHUTDOWN_MAX_MS).toBe(10_000);
    vi.advanceTimersByTime(SHUTDOWN_MAX_MS - 1);
    expect(closeAll).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(closeAll).toHaveBeenCalledTimes(1);
  });

  it("clears the timer when close settles before the bound", async () => {
    const { close, closeAll } = await signalWithFakeTimers();

    await close.mock.results[0]?.value;
    await new Promise(setImmediate);

    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(SHUTDOWN_MAX_MS);
    expect(closeAll).not.toHaveBeenCalled();
  });
});
