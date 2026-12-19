// AC-02.11 rows and rate: 10,000 rows, 20 uploads per user per hour.
import { describe, expect, it } from "vitest";
import { validatesAgainst } from "../helpers/contract.js";
import { tx, workbookBuffer } from "../import/isracard/helpers.js";
import { fixtureBytes, useImportsApp } from "./helpers.js";

const setup = useImportsApp();

const rowsFile = (count: number): Buffer =>
  workbookBuffer({
    rows: Array.from({ length: count }, (_, n) =>
      tx("02.01.00", `בית עסק ${n}`, 5, { voucher: `${n + 1}` }),
    ),
  });

describe("AC-02.11 transaction row limit", () => {
  it("rejects a file over 10,000 transaction rows with 422 IMPORT_TOO_MANY_ROWS and stores nothing", async () => {
    const { first, createSource, upload, imports, rows } = await setup();
    const response = await upload(first, await createSource(first), rowsFile(10_001));
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code: "IMPORT_TOO_MANY_ROWS", details: [] });
    expect(validatesAgainst("Error", response.body)).toBe(true);
    expect(await imports.countDocuments()).toBe(0);
    expect(await rows.countDocuments()).toBe(0);
  }, 60_000);

  it("accepts exactly 10,000 rows", async () => {
    const { first, createSource, upload, rows } = await setup();
    const response = await upload(first, await createSource(first), rowsFile(10_000));
    expect(response.status).toBe(201);
    expect(response.body.counts).toMatchObject({ totalRows: 10_000, accepted: 10_000 });
    expect(await rows.countDocuments()).toBe(10_000);
  }, 60_000);
});

describe("AC-02.11 rate limit: 20 uploads per user per hour", () => {
  it("answers the 21st attempt with 429 RATE_LIMITED and Retry-After; rejected files count too", async () => {
    const { first, second, createSource, upload, imports, rows } = await setup();
    const sourceId = await createSource(first);
    const oversized = Buffer.alloc(5_000_001);
    expect((await upload(first, sourceId, oversized)).status).toBe(413);
    for (let attempt = 2; attempt <= 20; attempt++) {
      const rejected = await upload(first, sourceId, Buffer.from("not a workbook"));
      expect(rejected.status).toBe(422);
    }

    const blocked = await upload(first, sourceId, fixtureBytes("normal-month"));

    expect(blocked.status).toBe(429);
    expect(blocked.body).toMatchObject({ code: "RATE_LIMITED", details: [] });
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect(validatesAgainst("Error", blocked.body)).toBe(true);
    expect(await imports.countDocuments()).toBe(0);
    expect(await rows.countDocuments()).toBe(0);

    const otherSource = await createSource(second);
    expect((await upload(second, otherSource, fixtureBytes("normal-month"))).status).toBe(201);
  }, 60_000);

  it("does not count requests that fail authentication", async () => {
    const { first, createSource, upload } = await setup();
    const sourceId = await createSource(first);
    for (let attempt = 0; attempt < 25; attempt++) {
      expect((await upload(undefined, sourceId, Buffer.from("x"))).status).toBe(401);
    }
    expect((await upload(first, sourceId, fixtureBytes("normal-month"))).status).toBe(201);
  });
});
