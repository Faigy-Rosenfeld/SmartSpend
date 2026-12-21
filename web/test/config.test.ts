import { describe, expect, it } from "vitest";
import config from "../vite.config";

describe("dev proxy (AC-W13)", () => {
  it("proxies /api to the local server on its default port", () => {
    const proxy = config.server?.proxy?.["/api"];
    expect(proxy).toMatchObject({
      target: process.env.SMARTSPEND_API_URL ?? "http://localhost:3000",
    });
    if (process.env.SMARTSPEND_API_URL === undefined) {
      expect(proxy).toMatchObject({ target: "http://localhost:3000" });
    }
  });
});
