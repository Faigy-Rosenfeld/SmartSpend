import { connect, createServer, type Socket } from "node:net";
import { MongoMemoryServer } from "mongodb-memory-server";

export const MONGO_VERSION = "7.0.14";

export const startMemoryMongo = (port?: number) =>
  MongoMemoryServer.create({ binary: { version: MONGO_VERSION }, instance: { port } });

export const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });

export interface ForwardingProxy {
  readonly port: number;
  forwardTo(port: number): void;
  close(): Promise<void>;
}

export const startForwardingProxy = (initialTarget: number): Promise<ForwardingProxy> =>
  new Promise((resolve, reject) => {
    let target = initialTarget;
    const sockets = new Set<Socket>();
    const track = (socket: Socket) => {
      sockets.add(socket);
      socket.on("error", () => socket.destroy());
      socket.on("close", () => sockets.delete(socket));
    };
    const server = createServer((client) => {
      track(client);
      const upstream = connect(target, "127.0.0.1");
      track(upstream);
      client.pipe(upstream).pipe(client);
    });
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      resolve({
        port: (server.address() as { port: number }).port,
        forwardTo: (port) => {
          target = port;
        },
        close: () =>
          new Promise<void>((done) => {
            sockets.forEach((socket) => socket.destroy());
            server.close(() => done());
          }),
      });
    });
  });
