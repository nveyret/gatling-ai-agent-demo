// Serves the two Vercel functions as a plain Node server: local rehearsals (npm run dev) and Upsun (npm start).
import { readFileSync } from "node:fs";
import http from "node:http";
import { join } from "node:path";
import assistant from "../api/assistant";
import health from "../api/health";

const PORT = Number(process.env.PORT ?? 3000);

http
  .createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", async () => {
      const r = req as any;
      try {
        r.body = raw ? JSON.parse(raw) : undefined;
      } catch {
        r.body = undefined;
      }
      const vres = res as any;
      vres.status = (code: number) => ((res.statusCode = code), vres);
      vres.json = (obj: unknown) => (res.setHeader("content-type", "application/json"), res.end(JSON.stringify(obj)), vres);
      const path = (req.url ?? "").split("?")[0];
      if (path === "/") {
        res.setHeader("content-type", "text/html; charset=utf-8");
        return res.end(readFileSync(join(__dirname, "../public/index.html")));
      }
      if (path === "/api/assistant") return assistant(r, vres);
      if (path === "/api/health") return health(r, vres);
      vres.status(404).json({ error: "not found" });
    });
  })
  .listen(PORT, () => console.log(`Shopping assistant on http://localhost:${PORT}`));
