// Serves the repo root on a free local port for the browser scripts (web audit, font fit), so they
// load docs/ the way GitHub Pages does, with the right content types and nothing outside the repo.
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".xml": "application/xml",
  ".woff2": "font/woff2",
};

export async function startStaticServer(
  root: string
): Promise<{ server: http.Server; baseUrl: string }> {
  const base = path.resolve(root);
  const server = http.createServer(async (request, res) => {
    const rawPath = decodeURIComponent((request.url || "/").split("?")[0] ?? "/");
    let rel = rawPath === "/" ? "docs/index.html" : rawPath.replace(/^\/+/, "");
    if (rel.endsWith("/")) rel = `${rel}index.html`;
    const full = path.resolve(base, rel);
    if (!full.startsWith(`${base}${path.sep}`)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    try {
      const data = await readFile(full);
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(full)] ?? "application/octet-stream",
      });
      res.end(data);
    } catch {
      // Like GitHub Pages: a missing address gets the site's own page with status 404.
      const notFound = await readFile(path.join(base, "docs", "404.html")).catch(() => "Not found");
      res.writeHead(404, { "Content-Type": MIME[".html"] });
      res.end(notFound);
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("Nepodařilo se otevřít lokální port.");
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}
