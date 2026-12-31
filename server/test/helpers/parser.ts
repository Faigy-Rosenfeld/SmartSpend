import { inject } from "vitest";
import type { FileParser } from "../../src/import/adapter.js";
import { parseUpload } from "../../src/import/parse-upload.js";

/** A file of the fresh build made by the global setup. */
export const builtFile = (path: string): URL => new URL(path, inject("buildUrl"));

/**
 * The code the parser process runs, limits included, run in the test's own process: for tests that
 * replace the library with a mock.
 */
export const inProcessParser: FileParser = (file) =>
  Promise.resolve().then(() => parseUpload(file));
