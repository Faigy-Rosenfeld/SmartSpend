// The parser process (ADR-0029 §4), seen from the server process: a new Node.js process for each
// file, with a heap limit, a time limit and an empty environment. Its output streams are ignored.

import { fork, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import { AppError } from "../errors.js";
import {
  ImportFileError,
  type FileParser,
  type ImportFileErrorCode,
  type ParseResult,
} from "./adapter.js";

export const HEAP_LIMIT_MB = 256;
export const TIME_LIMIT_MS = 10_000;
/** How long after the time limit a process that could not be ended is tried again. */
const KILL_RETRY_MS = 1_000;

/** What the parser process sends. */
export type ParserMessage =
  | { type: "ready" }
  | { type: "parsed"; result: ParseResult }
  | { type: "rejected"; code: ImportFileErrorCode }
  | { type: "failed"; errorClass?: string };

export interface ProcessParserOptions {
  entry?: URL;
  timeLimitMs?: number;
}

export interface ProcessParser {
  /** Settles only after its process has ended, so that a next parse never overlaps it. */
  parse: FileParser;
  /** For server shutdown: ends a running process, waits for it, and refuses further parses. */
  close: () => Promise<void>;
}

const unavailable = (): AppError => new AppError({ status: 503, code: "SERVICE_UNAVAILABLE" });

export function createProcessParser(options: ProcessParserOptions = {}): ProcessParser {
  const entry = fileURLToPath(options.entry ?? new URL("./parser-child.js", import.meta.url));
  const timeLimitMs = options.timeLimitMs ?? TIME_LIMIT_MS;
  const running = new Map<ChildProcess, { kill: () => void; end: Promise<void> }>();
  let closed = false;

  const run = (file: Buffer): Promise<ParseResult> =>
    new Promise((resolve, reject) => {
      const child = fork(entry, [], {
        // Both explicit: nothing of the server's environment or options (such as an env file) is
        // passed on.
        env: {},
        execArgv: [`--max-old-space-size=${HEAP_LIMIT_MB}`],
        serialization: "advanced",
        stdio: ["ignore", "ignore", "ignore", "ipc"],
      });
      let killing = false;
      // A refused kill emits "error" from inside kill(): that one is not answered with another kill.
      const kill = (): void => {
        killing = true;
        child.kill("SIGKILL");
        killing = false;
      };
      // At the time limit, and again later if the process could not be ended then.
      const expire = (): void => {
        kill();
        timer = setTimeout(expire, KILL_RETRY_MS);
      };
      let timer = setTimeout(expire, timeLimitMs);
      let ready = false;
      let answer: Exclude<ParserMessage, { type: "ready" }> | undefined;

      const settle = (): void => {
        if (closed) reject(unavailable());
        else if (answer?.type === "parsed") resolve(answer.result);
        else if (answer?.type === "rejected") reject(new ImportFileError(answer.code));
        else if (answer) {
          const fault = new Error("The parser process failed.");
          // The server's log shows an error's name, so this is what reaches it.
          fault.name = answer.errorClass ?? fault.name;
          reject(fault);
        }
        // It ran out of time or memory, or was killed, while it had the file.
        else if (ready) reject(new ImportFileError("IMPORT_FILE_UNREADABLE"));
        else reject(new Error("The parser process did not start."));
      };

      const end = new Promise<void>((done) => {
        const ended = (): void => {
          clearTimeout(timer);
          running.delete(child);
          settle();
          done();
        };
        child.once("close", ended);
        child.on("error", () => {
          // Without a pid nothing was started, so there is no end to wait for.
          if (child.pid === undefined) ended();
          else if (!killing) kill();
        });
      });
      running.set(child, { kill, end });

      child.on("message", (message: ParserMessage) => {
        if (message.type === "ready") {
          ready = true;
          child.send(file, (error) => {
            if (error) kill();
          });
          return;
        }
        answer = message;
        // The answer is here: the process is not left to end by itself.
        kill();
      });
    });

  return {
    parse: (file) => (closed ? Promise.reject(unavailable()) : run(file)),
    close: async () => {
      closed = true;
      const ends = [...running.values()].map(({ kill, end }) => {
        kill();
        return end;
      });
      await Promise.all(ends);
    },
  };
}
