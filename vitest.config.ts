import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["src/**/*.test.ts"] } },
      { test: { name: "http", include: ["tests/http/**/*.test.ts"] } },
      { test: { name: "integration", include: ["tests/integracao/**/*.test.ts"], fileParallelism: false } },
    ],
  },
});
