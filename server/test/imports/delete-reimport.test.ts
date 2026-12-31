// Importing a deleted row again (ADR-0030 §3; AC-02.29, AC-02.30, AC-09.12).
import { describe, expect, it } from "vitest";
import { useDashboardApp } from "../dashboard/helpers.js";
import type { AuthResponseBody } from "../helpers/auth-app.js";
import { tx, workbookBuffer } from "../import/isracard/helpers.js";
import { TRANSACTIONS, type TransactionBody } from "../transactions/helpers.js";
import { fixtureBytes } from "./helpers.js";

const dashboardApp = useDashboardApp();

const STATEMENT = workbookBuffer({
  rows: [tx("02.01.00", "Sample Cafe", 30), tx("03.01.00", "Sample Store", 40)],
});

const setup = async () => {
  const harness = await dashboardApp();
  const items = async (session: AuthResponseBody) => (await harness.list(session)).body.items;
  const remove = async (session: AuthResponseBody, item: TransactionBody | undefined) => {
    const response = await harness.send("DELETE", `${TRANSACTIONS}/${item?.id ?? ""}`, session);
    expect(response.status).toBe(204);
  };
  const importFile = async (session: AuthResponseBody, sourceId: string, file: Buffer) => {
    const preview = await harness.upload(session, sourceId, file);
    const committed = await harness.commit(session, preview.body.id);
    return { preview: preview.body, committed: committed.body };
  };
  return { ...harness, items, remove, importFile };
};

const descriptions = (list: TransactionBody[]) => list.map((item) => item.description).sort();

describe("AC-02.29 re-import of a deleted row into the same source (AC-S1-49.15)", () => {
  it("counts it as a duplicate at upload, in the detail and after commit", async () => {
    const { first, createSource, importFile, items, remove, get, dashboard } = await setup();
    const sourceId = await createSource(first);
    await importFile(first, sourceId, STATEMENT);
    const target = (await items(first)).find((item) => item.description === "Sample Cafe");
    await remove(first, target);

    const { preview, committed } = await importFile(first, sourceId, STATEMENT);

    const counts = { totalRows: 2, accepted: 0, rejected: 0, duplicates: 2, imported: 0 };
    expect(preview.counts).toEqual(counts);
    expect(committed.counts).toEqual(counts);
    expect((await get(first, preview.id)).body.counts).toEqual(counts);
    expect(descriptions(await items(first))).toEqual(["Sample Store"]);
    expect((await dashboard(first, "?month=2000-01")).body.current.totalExpensesMinor).toBe(4000);
  });

  it("holds for a deleted installment row (AC-S1-49.16)", async () => {
    const { first, createSource, importFile, items, remove } = await setup();
    const sourceId = await createSource(first);
    const file = fixtureBytes("installment-month-1");
    await importFile(first, sourceId, file);
    await remove(
      first,
      (await items(first)).find((item) => item.amountMinor === -10_000),
    );

    const { preview } = await importFile(first, sourceId, file);

    expect(preview.counts).toMatchObject({ totalRows: 2, accepted: 0, duplicates: 2 });
    expect((await items(first)).map((item) => item.amountMinor)).toEqual([-6490]);
  });

  it("holds for one of two identical rows without a voucher number (AC-S1-49.16)", async () => {
    const { first, createSource, importFile, items, remove } = await setup();
    const sourceId = await createSource(first);
    const file = workbookBuffer({
      rows: [tx("02.01.00", "Sample Cafe", 30), tx("02.01.00", "Sample Cafe", 30)],
    });
    await importFile(first, sourceId, file);
    const [target, kept] = await items(first);
    await remove(first, target);

    const { preview } = await importFile(first, sourceId, file);

    expect(preview.counts).toMatchObject({ totalRows: 2, accepted: 0, duplicates: 2 });
    expect((await items(first)).map((item) => item.id)).toEqual([kept?.id]);
  });
});

describe("AC-02.30 the commit re-check (AC-S1-49.17)", () => {
  it("a row imported and deleted after the preview is a duplicate at commit", async () => {
    const { first, createSource, upload, commit, importFile, items, remove, transactions } =
      await setup();
    const sourceId = await createSource(first);
    const pending = await upload(first, sourceId, STATEMENT);
    expect(pending.body.counts).toMatchObject({ accepted: 2, duplicates: 0 });
    await importFile(
      first,
      sourceId,
      workbookBuffer({ rows: [tx("02.01.00", "Sample Cafe", 30)] }),
    );
    await remove(first, (await items(first))[0]);

    const response = await commit(first, pending.body.id);

    expect(response.body.counts).toEqual({
      totalRows: 2,
      accepted: 1,
      rejected: 0,
      duplicates: 1,
      imported: 1,
    });
    expect(descriptions(await items(first))).toEqual(["Sample Store"]);
    expect(await transactions.countDocuments()).toBe(1);
  });
});

describe("AC-02.29 / AC-09.12 where a deleted row does come in (AC-S1-49.18, 49.20)", () => {
  it("a different source creates the deleted transaction again", async () => {
    const { first, createSource, importFile, items, remove } = await setup();
    await importFile(first, await createSource(first, "Sample Card"), STATEMENT);
    await remove(
      first,
      (await items(first)).find((item) => item.description === "Sample Cafe"),
    );

    const other = await createSource(first, "Sample Other Card");
    const { committed } = await importFile(first, other, STATEMENT);

    expect(committed.counts).toMatchObject({ duplicates: 0, imported: 2 });
    expect(descriptions(await items(first))).toEqual([
      "Sample Cafe",
      "Sample Store",
      "Sample Store",
    ]);
  });

  it("user A's kept fingerprint does not affect user B's import of the same file", async () => {
    const { first, second, createSource, importFile, items, remove } = await setup();
    await importFile(first, await createSource(first), STATEMENT);
    await remove(first, (await items(first))[0]);

    const { preview, committed } = await importFile(second, await createSource(second), STATEMENT);

    expect(preview.counts).toMatchObject({ accepted: 2, duplicates: 0 });
    expect(committed.counts.imported).toBe(2);
    expect(await items(second)).toHaveLength(2);
  });
});
