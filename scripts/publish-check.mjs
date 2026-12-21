// Runs publishCheck on the committed data files (CI, and `npm run publish-check` by hand).
// Same code as the editor's Publish button: src/editor/publishApi.ts. Exits 1 on any blocker.
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const dataDir = fileURLToPath(new URL("../data", import.meta.url));
const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
let code = 0;
try {
  const { checkData } = await vite.ssrLoadModule("/src/editor/publishApi.ts");
  const { blockers, warnings } = checkData(dataDir);
  for (const w of warnings) console.log(`warning: ${w.message}`);
  for (const b of blockers) console.log(`BLOCKER: ${b.message}`);
  if (blockers.length > 0) {
    console.log(`${blockers.length} blocker(s): not publishable.`);
    code = 1;
  } else console.log("publishCheck passed.");
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  code = 1;
} finally {
  await vite.close();
}
process.exit(code);
