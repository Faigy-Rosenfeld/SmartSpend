import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/helpers/global-mongo.ts", "test/helpers/global-parser-build.ts"],
    maxWorkers: 4,
  },
});
