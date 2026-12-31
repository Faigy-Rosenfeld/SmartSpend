// Stand-ins for the parser process's entry, written into a temporary folder by the test that uses
// them. Everything in them is invented (ADR-0003).

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll } from "vitest";
import { builtFile } from "./parser.js";

export const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

export interface Recorded {
  event: "start" | "sent";
  pid: number;
  /** For "start": how many of the processes started before it were still there. */
  othersAlive?: number;
  /** For "sent": the message's type and names, never its content. */
  type?: string;
  keys?: string[];
}

/** A temporary folder that lives as long as the test file. */
export function useEntries() {
  const folder = mkdtempSync(join(tmpdir(), "smartspend-parser-"));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  let count = 0;

  const file = (name: string, content: string | Buffer): string => {
    const path = join(folder, name);
    writeFileSync(path, content);
    return path;
  };

  /** An entry that runs `code`, after recording that it started. */
  const entry = (code: string) => {
    count += 1;
    const log = join(folder, `log-${count}`);
    const records = (): Recorded[] =>
      existsSync(log)
        ? readFileSync(log, "utf8")
            .split("\n")
            .filter(Boolean)
            .map((line) => JSON.parse(line) as Recorded)
        : [];
    const source = `
      import { appendFileSync, existsSync, readFileSync } from "node:fs";
      const log = ${JSON.stringify(log)};
      const record = (value) =>
        appendFileSync(log, JSON.stringify({ pid: process.pid, ...value }) + "\\n");
      const isAlive = ${isAlive.toString()};
      const earlier = existsSync(log)
        ? readFileSync(log, "utf8").split("\\n").filter(Boolean).map((line) => JSON.parse(line))
        : [];
      record({
        event: "start",
        othersAlive: earlier.filter((r) => r.event === "start" && isAlive(r.pid)).length,
      });
      ${code}
    `;
    const url = pathToFileURL(file(`entry-${count}.mjs`, source));
    const started = () => records().filter((r) => r.event === "start");
    return { url, records, started };
  };

  /** The real parser process of the fresh build, with every message it sends recorded. */
  const recordedParser = () =>
    entry(`
      const send = process.send.bind(process);
      process.send = (message, ...rest) => {
        const keys = Object.keys(message.result ?? message);
        record({ event: "sent", type: message.type, keys });
        return send(message, ...rest);
      };
      await import(${JSON.stringify(builtFile("import/parser-child.js").href)});
    `);

  return { file, entry, recordedParser };
}
