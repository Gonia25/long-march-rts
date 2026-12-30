import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: [
      "tests/sim/**/*.test.ts",
      "tests/assets/**/*.test.ts",
      "src/render/**/*.test.ts",
      "src/ui/**/*.test.ts",
      "src/audio/**/*.test.ts",
    ],
    reporters: ["default"],
    testTimeout: 480_000,
    hookTimeout: 240_000,
    teardownTimeout: 60_000,
    pool: "forks",
    fileParallelism: false,
  },
});
