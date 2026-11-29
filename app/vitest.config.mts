import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    // DB tests start a PGlite (Postgres in WebAssembly) and run the migrations: the cold start can pass 5 s.
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
