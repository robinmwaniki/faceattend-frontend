import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    css: true,
    clearMocks: true,
    // Keep Node/Electron security tests on node:test, not Vitest's jsdom runner.
    include: ["src/**/*.{test,spec}.{js,ts,jsx,tsx}"],
  },
});
