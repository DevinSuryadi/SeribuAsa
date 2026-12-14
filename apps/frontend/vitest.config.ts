import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "url";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    css: true,
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["node_modules", "e2e", "dist"],
    // Full-page render tests (dashboards, multi-step forms) take 5-12s under
    // parallel load on CI runners; the 5s default makes them fail at random.
    testTimeout: 30000,
    // The Supabase client is created on import and throws without a URL. CI has
    // no .env files, so tests get placeholders and never depend on local secrets.
    env: {
      VITE_SUPABASE_URL: "https://example.supabase.co",
      VITE_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: ["node_modules/", "src/test/setup.ts", "*.config.ts", "*.config.js"],
    },
    server: {
      deps: {
        inline: ["gsap"],
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(path.dirname(fileURLToPath(import.meta.url)), "./src"),
    },
  },
});
