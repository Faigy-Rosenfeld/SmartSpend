// Entry of the parser process (ADR-0029 §4): takes one file, answers once, and is then ended by the
// server process. Only codes and parsed rows leave it: never a library message or a cell's content
// outside a row.

import { writeFileSync } from "node:fs";
import { ImportFileError } from "./adapter.js";
import { parseUpload } from "./parse-upload.js";
import type { ParserMessage } from "./parser-process.js";

// On Linux: no memory contents are written to disk.
if (process.platform === "linux") {
  try {
    writeFileSync("/proc/self/coredump_filter", "0");
  } catch {
    // Not allowed here: the parse goes on.
  }
}

// A signal sent to the whole process group must not end a parse: the server process decides that.
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => undefined);

const send = (message: ParserMessage): void => {
  process.send?.(message);
};

process.once("message", (file: Buffer) => {
  try {
    send({ type: "parsed", result: parseUpload(file) });
  } catch (error) {
    send(
      error instanceof ImportFileError
        ? { type: "rejected", code: error.code }
        : // The class name only: a message could hold what was in the file.
          {
            type: "failed",
            errorClass: error instanceof Error ? error.constructor.name : "unknown",
          },
    );
  }
});

// Sent only after every import above has loaded.
send({ type: "ready" });
