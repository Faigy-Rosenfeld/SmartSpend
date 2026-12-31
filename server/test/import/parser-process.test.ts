// The parser process (ADR-0029 §4) seen through its FileParser: §7 tests 17 and 22 (memory), the
// outcomes of a process, its environment and the server's shutdown. Synthetic data only (ADR-0003).

import { execFile, fork, type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it, vi } from "vitest";
import { ImportFileError } from "../../src/import/adapter.js";
import { createProcessParser, type ProcessParserOptions } from "../../src/import/parser-process.js";
import { isAlive, useEntries } from "../helpers/parser-entries.js";
import { builtFile } from "../helpers/parser.js";
import { expectedOf, fixtureBytes, tx } from "./isracard/helpers.js";
import { file22 } from "./parser-files.js";

vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:child_process")>();
  return { ...actual, fork: vi.fn(actual.fork) };
});

const entries = useEntries();
const file = Buffer.from("invented");
const REAL = builtFile("import/parser-child.js");

const failureOf = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => {
      throw new Error("expected a rejection");
    },
    (error: unknown) => error,
  );

/** A stand-in that says it is ready and runs `onFile` once it has the file. */
const taking = (onFile: string): string => `
  process.once("message", () => { ${onFile} });
  process.send({ type: "ready" });
`;
/** Never ends by itself. */
const stays = "setInterval(() => {}, 1000);";

async function outcomeOf(code: string, options: ProcessParserOptions = {}) {
  const entry = entries.entry(code);
  const parser = createProcessParser({ entry: entry.url, ...options });
  const error = await failureOf(parser.parse(file));
  return { error, pid: entry.started()[0]?.pid ?? 0 };
}

describe("ADR-0029 §7 #17: every committed fixture through the parser process", () => {
  interface Expected {
    result: "preview" | "rejected";
    chargeDate?: string;
    counts?: { totalRows: number; rejected: number };
    rows?: Record<string, unknown>[];
    rejectedRows?: unknown[];
    error?: { code: string };
  }
  const scenarios = readdirSync(new URL("../fixtures/isracard/", import.meta.url))
    .filter((name) => name.endsWith(".expected.json"))
    .map((name) => name.replace(".expected.json", ""));

  it("covers all 22 fixtures", () => {
    expect(scenarios).toHaveLength(22);
  });

  it.each(scenarios)(
    "%s",
    async (scenario) => {
      const expected = expectedOf(scenario) as Expected;
      const answer = createProcessParser({ entry: REAL }).parse(fixtureBytes(scenario));

      if (expected.result === "rejected") {
        const error = await failureOf(answer);
        expect(error).toBeInstanceOf(ImportFileError);
        expect((error as ImportFileError).code).toBe(expected.error?.code);
        return;
      }
      const result = await answer;
      expect(result.rows).toEqual(expected.rows?.map((row) => ({ ...row, outcome: undefined })));
      expect(result.rejectedRows).toEqual(expected.rejectedRows);
      expect(result.counts).toMatchObject({
        totalRows: expected.counts?.totalRows,
        rejected: expected.counts?.rejected,
      });
      expect(result.chargeDate).toBe(expected.chargeDate);
    },
    30_000,
  );
});

describe("how a parser process ends", () => {
  const unreadable = async (code: string, options?: ProcessParserOptions) => {
    const { error, pid } = await outcomeOf(code, options);
    expect(error).toBeInstanceOf(ImportFileError);
    expect((error as ImportFileError).code).toBe("IMPORT_FILE_UNREADABLE");
    expect(isAlive(pid)).toBe(false);
  };
  /** A server error: neither a rejected file nor an error with a status of its own. */
  const serverError = async (code: string, options?: ProcessParserOptions) => {
    const { error } = await outcomeOf(code, options);
    expect((error as Error).name).toBe("Error");
  };

  it("on its own with the file: the file could not be read", async () => {
    await unreadable(taking("process.exit(1);"));
  }, 30_000);

  it("killed with the file: the file could not be read", async () => {
    await unreadable(taking('process.kill(process.pid, "SIGKILL");'));
  }, 30_000);

  it("out of memory: the file could not be read, before the time limit", async () => {
    const started = Date.now();
    await unreadable(taking("const kept = []; for (;;) kept.push(new Array(100000).fill(0.5));"), {
      timeLimitMs: 25_000,
    });
    expect(Date.now() - started).toBeLessThan(25_000);
  }, 40_000);

  it("past the time limit with the file: the file could not be read", async () => {
    await unreadable(taking(stays), { timeLimitMs: 2_000 });
  }, 30_000);

  it("before it has loaded: a server error", async () => {
    await serverError("process.exit(1);");
  }, 30_000);

  it("never ready within the time limit: a server error", async () => {
    await serverError(stays, { timeLimitMs: 1_000 });
  }, 30_000);

  it("with a missing entry file: a server error", async () => {
    const parser = createProcessParser({ entry: new URL("./no-such-file.js", import.meta.url) });
    expect(((await failureOf(parser.parse(file))) as Error).name).toBe("Error");
  }, 30_000);

  it("that could not be spawned: a server error, without waiting for an end", async () => {
    const unspawned = Object.assign(new EventEmitter(), { pid: undefined, kill: () => false });
    vi.mocked(fork).mockImplementationOnce(() => {
      process.nextTick(() => unspawned.emit("error", new Error("synthetic")));
      return unspawned as unknown as ChildProcess;
    });

    const error = await failureOf(createProcessParser({ entry: REAL }).parse(file));

    expect((error as Error).name).toBe("Error");
  });

  it("after reporting a fault of ours: a server error", async () => {
    await serverError(taking('process.send({ type: "failed" });'));
  }, 30_000);

  it("after answering a code: that code, even if it does not end by itself", async () => {
    const answer = '{ type: "rejected", code: "IMPORT_TOO_MANY_ROWS" }';
    const { error, pid } = await outcomeOf(taking(`process.send(${answer}); ${stays}`));

    expect((error as ImportFileError).code).toBe("IMPORT_TOO_MANY_ROWS");
    expect(isAlive(pid)).toBe(false);
  }, 30_000);
});

describe("the parser process's environment", () => {
  it("holds no env file, option or variable of the server", async () => {
    const probe = entries.entry(
      taking(`process.send({ type: "parsed", result: {
        names: Object.keys(process.env),
        options: process.execArgv,
      } });`),
    );
    const envFile = entries.file("marker.env", "INVENTED_MARKER=invented\n");
    // A server of its own, started with an env file as `npm start` starts it.
    const server = entries.file(
      "server.mjs",
      `
        const { createProcessParser } = await import(${JSON.stringify(
          builtFile("import/parser-process.js").href,
        )});
        const parser = createProcessParser({ entry: new URL(${JSON.stringify(probe.url.href)}) });
        const child = await parser.parse(Buffer.from("invented"));
        console.log(JSON.stringify({
          child,
          server: { marker: process.env.INVENTED_MARKER, options: process.execArgv },
        }));
      `,
    );

    const { stdout } = await promisify(execFile)(
      process.execPath,
      [`--env-file=${envFile}`, server],
      { env: { ...process.env, NODE_OPTIONS: "--no-deprecation", INVENTED_SETTING: "invented" } },
    );
    const seen = JSON.parse(stdout) as {
      child: { names: string[]; options: string[] };
      server: { marker?: string; options: string[] };
    };

    expect(seen.server.marker).toBe("invented");
    expect(seen.server.options).toContain(`--env-file=${envFile}`);
    expect(seen.child.options).toEqual(["--max-old-space-size=256"]);
    // What Windows adds to every new process by itself.
    const system = /^(HOMEDRIVE|HOMEPATH|LOGONSERVER|PATH|SYSTEMDRIVE|SYSTEMROOT|TEMP)$/i;
    const user = /^(USERDOMAIN|USERNAME|USERPROFILE|WINDIR)$/i;
    const own = seen.child.names.filter((name) =>
      process.platform === "win32"
        ? !system.test(name) && !user.test(name)
        : !name.startsWith("__"),
    );
    expect(own).toEqual([]);
  }, 30_000);
});

describe("ADR-0029 §7 #22: the server process's memory", () => {
  /**
   * Parses `upload` in a new process of its own, which stands for the server process, and gives the
   * outcome and by how much that process's peak memory grew.
   */
  async function measured(upload: Buffer | string, entry?: URL) {
    const path =
      typeof upload === "string" ? upload : entries.file(`upload-${upload.length}`, upload);
    const warmUp = fileURLToPath(
      new URL("../fixtures/isracard/normal-month.xlsx", import.meta.url),
    );
    const moduleUrl = builtFile("import/parser-process.js").href;
    const server = entries.file(
      "memory.mjs",
      `
        import { readFileSync } from "node:fs";
        // Linux's maxRSS starts at the peak of the process that started this one; VmHWM does not.
        const peakKiB = () =>
          process.platform === "linux"
            ? Number(/VmHWM:\\s+(\\d+)/.exec(readFileSync("/proc/self/status", "utf8"))[1])
            : process.resourceUsage().maxRSS;
        const [moduleUrl, warmUp, path, entry] = process.argv.slice(2);
        const { createProcessParser } = await import(moduleUrl);
        // Without an entry, the file beside the built module is used, as in production.
        await createProcessParser().parse(readFileSync(warmUp));
        const parser = createProcessParser(entry ? { entry: new URL(entry) } : {});
        const upload = readFileSync(path);
        const before = peakKiB();
        let outcome;
        let answer;
        try {
          answer = await parser.parse(upload);
          outcome = "parsed";
        } catch (error) {
          outcome = error.code;
        }
        const grownKiB = peakKiB() - before;
        console.log(JSON.stringify({ outcome, grownKiB, rows: answer?.rows?.length ?? 0 }));
      `,
    );
    const { stdout } = await promisify(execFile)(process.execPath, [
      server,
      moduleUrl,
      warmUp,
      path,
      ...(entry ? [entry.href] : []),
    ]);
    return JSON.parse(stdout) as { outcome: string; grownKiB: number; rows: number };
  }

  const LIMIT_KIB = 50 * 1024;

  // Without this, a measurement that sees nothing would pass the two tests below.
  it("is measured: an answer of 100,000,000 characters that is received does show", async () => {
    const answering = entries.entry(
      taking(`
        const rows = Array.from({ length: 200 }, (_, n) => String(n).padEnd(500000, "x"));
        process.send({ type: "parsed", result: { rows } });
      `),
    );

    const result = await measured(Buffer.from("invented"), answering.url);

    expect(result).toMatchObject({ outcome: "parsed", rows: 200 });
    expect(result.grownKiB).toBeGreaterThan(LIMIT_KIB);
  }, 60_000);

  it.each([
    ["merchant name", tx("02.01.00", "SHARED-TEXT", 5, { voucher: "1" })],
    ["voucher number", tx("02.01.00", "name", 5, { voucher: "SHARED-TEXT" })],
  ])(
    "grows by less than 50 MB for one long text as %s in 9,900 rows",
    async (_field, row) => {
      const result = await measured(file22(row));

      expect(result).toMatchObject({ outcome: "IMPORT_FILE_UNREADABLE", rows: 0 });
      expect(result.grownKiB).toBeLessThan(LIMIT_KIB);
    },
    60_000,
  );
});

describe("the server's shutdown", () => {
  const unavailable = { name: "AppError", status: 503, code: "SERVICE_UNAVAILABLE" };

  it("ends the running process, waits for it and refuses further parses", async () => {
    const entry = entries.entry(taking(stays));
    const parser = createProcessParser({ entry: entry.url, timeLimitMs: 25_000 });
    const running = failureOf(parser.parse(file));
    const pid = await vi.waitFor(() => {
      const found = entry.started()[0]?.pid;
      if (found === undefined) throw new Error("not started yet");
      return found;
    }, 10_000);

    await parser.close();

    expect(isAlive(pid)).toBe(false);
    expect(await running).toMatchObject(unavailable);
    expect(await failureOf(parser.parse(file))).toMatchObject(unavailable);
    expect(entry.started()).toHaveLength(1);
  }, 30_000);

  it("has nothing to wait for when no file is being parsed", async () => {
    const parser = createProcessParser({ entry: REAL });
    await parser.close();
    expect(await failureOf(parser.parse(file))).toMatchObject(unavailable);
  });

  it("gives no result for a file that was being parsed", async () => {
    const parser = createProcessParser({ entry: REAL });
    const outcome = failureOf(parser.parse(fixtureBytes("normal-month")));

    await parser.close();

    expect(await outcome).toMatchObject(unavailable);
  }, 30_000);
});
