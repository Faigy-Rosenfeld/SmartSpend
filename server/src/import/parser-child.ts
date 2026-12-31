// Entry of the parser process (ADR-0029 §4): takes one file, answers once, and is then ended by the
// server process. Only codes and parsed rows leave it: never a library message or a cell's content
// outside a row.

import { ImportFileError } from "./adapter.js";
import { parseUpload } from "./parse-upload.js";
import type { ParserMessage } from "./parser-process.js";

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
        : { type: "failed" },
    );
  }
});

// Sent only after every import above has loaded.
send({ type: "ready" });
