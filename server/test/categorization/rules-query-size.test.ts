// S1-47 (ADR-0029 PR 2): the rule lookup is sent to MongoDB in size-limited queries, with the same
// results as one query. Every name and value is synthetic (ADR-0003).

import { BSON, MongoClient, ObjectId, type Document } from "mongodb";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createCategorizer } from "../../src/categorization/pipeline.js";
import { createRulesRepository } from "../../src/categorization/rules-repository.js";
import { createRulesStore, type RuleDocument } from "../../src/categorization/rules-store.js";
import { createDbAccess } from "../../src/db.js";
import { sharedMongo } from "../helpers/mongo.js";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const MONGO_QUERY_LIMIT_BYTES = 16 * 1024 * 1024;
const mongo = sharedMongo();
const client = new MongoClient(mongo.uri);
const store = createRulesStore(createDbAccess(client, mongo.database("rules_query_size")));
const clock = () => new Date();

const userA = new ObjectId();
const userB = new ObjectId();

/** A repository that records every filter it sends to MongoDB. */
function recordingRepository(maxQueryBytes?: number) {
  const filters: Document[] = [];
  const recording = {
    async collection() {
      const rules = await store.collection();
      return new Proxy(rules, {
        get(target, key) {
          if (key === "find") {
            return (filter: Document): unknown => {
              filters.push(filter);
              return target.find(filter);
            };
          }
          const value: unknown = Reflect.get(target, key);
          return typeof value === "function" ? (value.bind(target) as unknown) : value;
        },
      });
    },
  };
  const repository = createRulesRepository(recording, clock, maxQueryBytes);
  const sentNames = () => filters.map((filter) => (filter["match"] as { $in: string[] }).$in);
  return { repository, filters, sentNames };
}

/** The lookup as it was before the split: all names in one query. */
async function oneQuery(userId: ObjectId, names: string[]): Promise<RuleDocument[]> {
  const rules = await store.collection();
  return rules.find({ userId, matchType: "equals", match: { $in: names } }).toArray();
}

const byMatch = (rules: RuleDocument[]) =>
  [...rules].sort((a, b) => a.match.localeCompare(b.match));

// 60 names of 9 bytes each, already in normalized form. With a 100-byte budget several queries are needed.
const names = Array.from({ length: 60 }, (_, i) => `name${String(i).padStart(5, "0")}`);
const SMALL_BUDGET = 100;

beforeAll(async () => {
  const rules = createRulesRepository(store, clock);
  for (const [i, name] of names.entries()) {
    if (i % 3 !== 1) await rules.saveRule(userA, name, `category-a-${i}`);
    if (i % 2 === 0) await rules.saveRule(userB, name, `category-b-${i}`);
  }
  await rules.saveRule(userB, "only b", "category-b");
});

afterAll(async () => {
  await client.close();
});

describe("S1-47 split lookup gives the same rules as one query", () => {
  it("finds every rule once, including at batch boundaries and in different batches", async () => {
    const { repository, sentNames } = recordingRepository(SMALL_BUDGET);
    const found = await repository.findEqualsRules(userA, names);
    const batches = sentNames();

    expect(batches.length).toBeGreaterThan(5);
    expect(batches.flat()).toEqual(names);
    expect(byMatch(found)).toEqual(byMatch(await oneQuery(userA, names)));
    expect(found).toHaveLength(40);

    const stored = new Set(found.map((rule) => rule.match));
    const edges = batches.flatMap((batch) => [batch[0] ?? "", batch.at(-1) ?? ""]);
    const expectedEdges = edges.filter((name) => names.indexOf(name) % 3 !== 1);
    expect(expectedEdges.length).toBeGreaterThan(5);
    expect(expectedEdges.filter((name) => !stored.has(name))).toEqual([]);
  });

  it("returns the same rules for every budget from one name per query to one query", async () => {
    const reference = byMatch(await oneQuery(userA, names));
    for (let budget = 1; budget <= 2_000; budget += 37) {
      const { repository } = recordingRepository(budget);
      expect(byMatch(await repository.findEqualsRules(userA, names))).toEqual(reference);
    }
  });

  it("returns nothing when no name has a rule", async () => {
    const { repository, sentNames } = recordingRepository(SMALL_BUDGET);
    const unknown = names.map((name) => `${name} unknown`);
    expect(await repository.findEqualsRules(userA, unknown)).toEqual([]);
    expect(sentNames().length).toBeGreaterThan(1);
  });

  it("sends no query for an empty input", async () => {
    const { repository, filters } = recordingRepository(SMALL_BUDGET);
    expect(await repository.findEqualsRules(userA, [])).toEqual([]);
    expect(filters).toEqual([]);
  });

  it("never returns another user's rules, in any query", async () => {
    const { repository, filters } = recordingRepository(SMALL_BUDGET);
    const asked = [...names, "only b"];
    const found = await repository.findEqualsRules(userA, asked);

    expect(filters.length).toBeGreaterThan(1);
    expect(filters.map((filter) => filter["userId"] as ObjectId)).toEqual(filters.map(() => userA));
    expect(filters.every((filter) => filter["matchType"] === "equals")).toBe(true);
    expect(found.every((rule) => rule.userId.equals(userA))).toBe(true);
    expect(found.map((rule) => rule.match)).not.toContain("only b");
  });

  it("returns a rule once when its name appears again in a later query", async () => {
    const { repository } = recordingRepository(SMALL_BUDGET);
    const repeated = [...names, ...names, names[0] ?? ""];
    const found = await repository.findEqualsRules(userA, repeated);
    expect(byMatch(found)).toEqual(byMatch(await oneQuery(userA, repeated)));
  });

  it("categorizes mixed rows exactly as with one query", async () => {
    // Raw spellings that normalize back to the name.
    const variants = [
      (name: string) => name,
      (name: string) => name.toUpperCase(),
      (name: string) => ` ${name}!! `,
      (name: string) => `${name} 123`,
      (name: string) => `${name} סניף 4`,
      (name: string) => `\u200f${name}`,
    ];
    const rows = [
      ...names.map((name, i) => variants[i % variants.length]?.(name) ?? name),
      ...names,
      ...["sample grocer", "Sample Transfer", "unknown shop", "", "123"],
    ].map((description) => ({ description, amount: -1 }));
    const deps = {
      categories: {
        // One rule target is archived and one is not visible.
        findVisible: (_userId: ObjectId, id: string) =>
          Promise.resolve(
            id === "category-a-6" ? undefined : ({ id, archived: id === "category-a-3" } as never),
          ),
      },
      // The first entry is also a rule name, so the rule has to win over it.
      merchants: ["name00000", "name00001", "sample grocer"].map((match) => ({
        match,
        matchType: "equals" as const,
        category: "groceries",
      })),
      transferKeywords: ["sample transfer"],
    };
    const { repository, filters } = recordingRepository(SMALL_BUDGET);
    const single = { ...repository, findEqualsRules: oneQuery };

    const split = await createCategorizer({ ...deps, rules: repository }).categorizeRows(
      userA,
      rows,
    );
    const whole = await createCategorizer({ ...deps, rules: single }).categorizeRows(userA, rows);

    expect(filters.length).toBeGreaterThan(5);
    expect(split).toStrictEqual(whole);
    expect(split).toHaveLength(rows.length);
    expect(new Set(split.map((result) => result.categorySource))).toEqual(
      new Set(["rule", "system", "none"]),
    );
  });

  it("sends a name larger than the budget in a query of its own", async () => {
    const { repository, sentNames } = recordingRepository(SMALL_BUDGET);
    const long = "long ".repeat(100).trim();
    await repository.saveRule(userA, long, "category-long");
    const first = names[0] ?? "";
    const last = names[2] ?? "";

    const found = await repository.findEqualsRules(userA, [first, long, last]);

    expect(sentNames()).toEqual([[first], [long], [last]]);
    expect(found.map((rule) => rule.match).sort()).toEqual([long, first, last].sort());
  });
});

// Distinct names of `length` characters of `filler`, each with its own first letter.
const bigNames = (count: number, length: number, filler: string) =>
  Array.from({ length: count }, (_, i) => String.fromCodePoint(0x4e00 + i).padEnd(length, filler));

describe.each([
  ["20,000,000 one-byte characters", bigNames(2_000, 10_000, "a"), 19_000_000],
  ["6,000,000 three-byte characters (18 MB)", bigNames(1_200, 5_000, "字"), 17_000_000],
  ["5,000,000 three-byte characters (15 MB)", bigNames(1_000, 5_000, "界"), 14_900_000],
])("S1-47 distinct names of %s in total", (_label, large, minimumBytes) => {
  const wanted = [large[0] ?? "", large[large.length >> 1] ?? "", large.at(-1) ?? ""];

  beforeAll(async () => {
    const rules = createRulesRepository(store, clock);
    for (const name of wanted) await rules.saveRule(userA, name, "groceries");
  });

  it("finds the rules with the default budget, every query under 16 MB", async () => {
    expect(new Set(large).size).toBe(large.length);
    expect(large.reduce((sum, name) => sum + Buffer.byteLength(name), 0)).toBeGreaterThan(
      minimumBytes,
    );
    const { repository, filters, sentNames } = recordingRepository();

    const found = await repository.findEqualsRules(userA, large);

    expect(found.map((rule) => rule.match).sort()).toEqual([...wanted].sort());
    expect(sentNames().flat()).toEqual(large);
    for (const filter of filters) {
      expect(BSON.calculateObjectSize(filter)).toBeLessThan(MONGO_QUERY_LIMIT_BYTES);
    }
  });

  it("categorizes the rows from those rules", async () => {
    const categorizer = createCategorizer({
      rules: createRulesRepository(store, clock),
      categories: {
        findVisible: () => Promise.resolve({ id: "groceries", archived: false } as never),
      },
    });
    const results = await categorizer.categorizeRows(
      userA,
      large.map((description) => ({ description, amount: -1 })),
    );
    expect(results).toHaveLength(large.length);
    expect(results.filter((result) => result.categorySource === "rule")).toHaveLength(3);
  });
});
