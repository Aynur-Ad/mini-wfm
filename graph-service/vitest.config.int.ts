import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["src/test/**/*.int-spec.ts"],
    hookTimeout: 420000,
    testTimeout: 120000,
    fileParallelism: false,
  },
});
