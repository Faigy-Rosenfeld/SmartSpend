import { describe, expect, it } from "vitest";
import { SERVICE_NAME } from "../src/version.js";

describe("skeleton", () => {
  it("exposes the service name", () => {
    expect(SERVICE_NAME).toBe("smartspend-server");
  });
});
