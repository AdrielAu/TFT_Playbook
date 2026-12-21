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
    const send = (code, body) => {
      res.statusCode = code;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(body));
    };
    if (!api.isLocalRequest(req, PORT)) return send(403, { error: "forbidden" });
    if (url === "/") {
      res.statusCode = 302;
      res.setHeader("location", "/editor/index.html");
      return res.end();
    }
    try {
      // Refresh: only the maintainer's clicks start it; accept is the only step that writes.
      if (url === "/api/refresh/status" && req.method === "GET") return send(200, await refresh.status());
      if (url === "/api/refresh/start" && req.method === "POST") return send(200, await refresh.start());
      if (url === "/api/refresh/cancel" && req.method === "POST") return (refresh.cancel(), send(200, { ok: true }));
      if ((url === "/api/refresh/accept" || url === "/api/refresh/new-set" || url === "/api/publish") && req.method === "POST") {
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 1000) return send(413, { error: "body too large" });
        }
        const json = JSON.parse(body || "{}");
        if (url === "/api/publish") return send(200, publishApi.publish(dataDir, "switchTo" in json ? { switchTo: json.switchTo } : {}));
        if (url === "/api/refresh/new-set") return send(200, { ok: true, ...refresh.startNewSet(String(json.patch ?? "")) });
        refresh.accept(String(json.patch ?? ""));
        return send(200, { ok: true });
      }
      // Publish: the check is re-run here from the files on disk; the browser's view is not trusted.
      if (url === "/api/publish/check" && req.method === "GET") return send(200, publishApi.previewPublish(dataDir, query === "switch=1"));
      if (url === "/api/data" && req.method === "GET") return send(200, api.loadData(dataDir));
      if (url === "/api/playbook" && req.method === "PUT") {
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > api.MAX_BODY) return send(413, { error: "body too large" });
        }
        api.savePlaybook(dataDir, body);
        return send(200, { ok: true });
      }
    } catch (e) {
      return send(400, { error: e instanceof Error ? e.message : String(e) });
    }
    next();
  },
});

await vite.listen();
console.log(`TFT Playbook editor: http://localhost:${PORT}/ (this computer only)`);
