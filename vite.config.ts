import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { publishedData } from "./scripts/published-data.ts";

// GitHub Pages serves the site at /TFT_Playbook/.
export default defineConfig({
  base: "/TFT_Playbook/",
  plugins: [react(), publishedData(fileURLToPath(new URL("./data", import.meta.url)))],
  test: { include: ["tests/**/*.test.ts"] },
});
