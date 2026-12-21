// Local editor server: `npm run editor`. Never part of the Pages build (the build only
// bundles /index.html). Listens on localhost only; reads and writes data/ through the
// shared schema and serializer (src/editor/api.ts).
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

const PORT = Number(process.env.EDITOR_PORT) || 5174;
const dataDir = fileURLToPath(new URL("../data", import.meta.url));

const vite = await createServer({
  configFile: false,
  plugins: [react()],
  server: { host: "127.0.0.1", port: PORT, strictPort: true },
  // Scan only the editor page: the site page imports virtual:published-data, which this server has no plugin for.
  optimizeDeps: { entries: ["editor/index.html"] },
  appType: "mpa",
});

const api = await vite.ssrLoadModule("/src/editor/api.ts");
const publishApi = await vite.ssrLoadModule("/src/editor/publishApi.ts");
const refresh = (await vite.ssrLoadModule("/src/editor/refreshApi.ts")).createRefresh(dataDir);

// Runs before Vite's own middleware, so every request (files too) passes the host check.
vite.middlewares.stack.unshift({
  route: "",
  handle: async (req, res, next) => {
    const [url, query = ""] = (req.url ?? "").split("?");
    const params = new URLSearchParams(query);
    const send = (code, body) => {
      res.statusCode = code;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(body));
    };
    if (!api.isLocalRequest(req, PORT)) return send(403, { error: "forbidden" });
    if (url === "/") {
      res.statusCode = 302;
      res.setHeader("location", `/editor/index.html${query ? `?${query}` : ""}`); // keeps ?set=N
      return res.end();
    }
    try {
      // Refresh: only the maintainer's clicks start it; accept is the only step that writes.
      if (url === "/api/refresh/status" && req.method === "GET") return send(200, await refresh.status());
      if (url === "/api/refresh/start" && req.method === "POST") return send(200, await refresh.start());
      if (url === "/api/refresh/cancel" && req.method === "POST") return (refresh.cancel(), send(200, { ok: true }));
      if ((url === "/api/refresh/accept" || url === "/api/refresh/new-set" || url === "/api/publish") && req.method === "POST") {
        const json = JSON.parse((await api.readBody(req, 1000)) || "{}");
        // Every one of these starts from what the page shows, so each carries the revision the page loaded.
        if (url === "/api/publish") {
          const options = { set: json.set, revision: json.revision };
          return send(200, publishApi.publish(dataDir, "switchTo" in json ? { ...options, switchTo: json.switchTo } : options));
        }
        if (url === "/api/refresh/new-set") return send(200, { ok: true, ...refresh.startNewSet(String(json.patch ?? ""), json.revision) });
        refresh.accept(String(json.patch ?? ""), json.revision);
        return send(200, { ok: true });
      }
      // Publish: the check is re-run here from the files on disk; the browser's view is not trusted.
      if (url === "/api/publish/check" && req.method === "GET") return send(200, publishApi.previewPublish(dataDir, params.get("set"), params.get("switch") === "1"));
      if (url === "/api/data" && req.method === "GET") {
        const set = api.resolveSet(dataDir, params.get("set"));
        return send(200, { ...api.loadData(dataDir, set), revision: api.revisionOf(dataDir, set), sets: api.listSets(dataDir) });
      }
      if (url === "/api/playbook" && req.method === "PUT") {
        const body = await api.readBody(req, api.MAX_BODY);
        return send(200, { ok: true, revision: api.savePlaybook(dataDir, body, { set: params.get("set"), revision: req.headers["if-match"] }) });
      }
    } catch (e) {
      return send(e?.status ?? 400, { error: api.errorMessage(e) });
    }
    next();
  },
});

await vite.listen();
console.log(`TFT Playbook editor: http://localhost:${PORT}/ (this computer only)`);
