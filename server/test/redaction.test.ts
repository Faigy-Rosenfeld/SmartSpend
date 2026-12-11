import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { REDACT_PATHS, REDACTED } from "../src/logging.js";
import { captureLogs } from "./helpers/log-capture.js";

const apps: ReturnType<typeof buildApp>[] = [];

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

const logObject = async (payload: Record<string, unknown>) => {
  const logs = captureLogs();
  const app = buildApp({ logLevel: "info", logStream: logs.stream });
  apps.push(app);
  await app.ready();
  app.log.info(payload, "synthetic");
  return logs;
};

const objectForPath = (path: string, value: string): Record<string, unknown> => {
  const segments = path
    .replace(/\["([^"]+)"\]/g, ".$1")
    .split(".")
    .map((segment) => (segment === "*" ? "wrapper" : segment));
  return segments.reduceRight<unknown>((inner, key) => ({ [key]: inner }), value) as Record<
    string,
    unknown
  >;
};

describe("AC-5 log redaction of a request-shaped object", () => {
  it("removes password, authorization, description and file content", async () => {
    const logs = await logObject({
      req: { headers: { authorization: "Bearer SYNTHETIC_TOKEN" } },
      body: {
        password: "SYNTHETIC_PASSWORD",
        description: "SYNTHETIC_DESCRIPTION",
        fileContent: "SYNTHETIC_FILE_CONTENT",
      },
    });

    for (const value of [
      "SYNTHETIC_TOKEN",
      "SYNTHETIC_PASSWORD",
      "SYNTHETIC_DESCRIPTION",
      "SYNTHETIC_FILE_CONTENT",
    ]) {
      expect(logs.text()).not.toContain(value);
    }
  });
});

describe("AC-6 redaction list", () => {
  it.each(REDACT_PATHS)("redacts %s", async (path) => {
    const value = "SYNTHETIC_SECRET_VALUE";
    const logs = await logObject(objectForPath(path, value));

    expect(logs.text()).not.toContain(value);
    expect(logs.text()).toContain(`"${REDACTED}"`);
  });

  it("covers the required paths and keys", () => {
    expect(REDACT_PATHS).toEqual(
      expect.arrayContaining([
        "req.headers.authorization",
        "req.headers.cookie",
        'res.headers["set-cookie"]',
      ]),
    );
    for (const key of [
      "password",
      "token",
      "description",
      "email",
      "displayName",
      "file",
      "fileContent",
    ]) {
      expect(REDACT_PATHS).toEqual(
        expect.arrayContaining([key, `*.${key}`, `body.${key}`, `req.body.${key}`]),
      );
    }
    expect(REDACTED).toBe("[Redacted]");
  });
});
