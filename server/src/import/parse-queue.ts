// The upload queue (ADR-0029 §4): one file is parsed at a time per server process, a limited number
// of uploads wait for their turn in order of arrival, and a further one is refused at once.

import { setImmediate as nextTurn } from "node:timers/promises";
import { AppError } from "../errors.js";

export const MAX_WAITING_UPLOADS = 3;

// Event loop turns a waiting upload gives before it starts, so that a disconnect is seen first.
const TURNS_BEFORE_START = 3;

export type ParseQueue = <T>(task: () => Promise<T>, signal?: AbortSignal) => Promise<T>;

/**
 * Runs `task` in its turn and frees the place however it ends. Throws 503 SERVICE_UNAVAILABLE when
 * no place is left, and the signal's reason when it aborts before the task has started.
 */
export function createParseQueue(): ParseQueue {
  let busy = false;
  const waiting: (() => void)[] = [];

  const release = (): void => {
    const next = waiting.shift();
    if (next) next();
    else busy = false;
  };

  const waitForTurn = (signal?: AbortSignal): Promise<void> => {
    if (waiting.length >= MAX_WAITING_UPLOADS) {
      throw new AppError({ status: 503, code: "SERVICE_UNAVAILABLE" });
    }
    return new Promise((resolve, reject) => {
      const start = (): void => {
        signal?.removeEventListener("abort", leave);
        resolve();
      };
      const leave = (): void => {
        waiting.splice(waiting.indexOf(start), 1);
        reject(signal?.reason as Error);
      };
      waiting.push(start);
      signal?.addEventListener("abort", leave, { once: true });
    });
  };

  return async (task, signal) => {
    signal?.throwIfAborted();
    const mustWait = busy;
    if (mustWait) await waitForTurn(signal);
    busy = true;
    try {
      if (mustWait) {
        for (let turn = 0; turn < TURNS_BEFORE_START; turn += 1) await nextTurn();
        signal?.throwIfAborted();
      }
      return await task();
    } finally {
      release();
    }
  };
}
