import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// GitHub Pages serves the site at /TFT_Playbook/.
export default defineConfig({
  base: "/TFT_Playbook/",
  plugins: [react()],
  test: { include: ["tests/**/*.test.ts"] },
});
