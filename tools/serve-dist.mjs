import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { createServer } from "node:http";

const host = "127.0.0.1";
const port = Number(process.argv[2] ?? "4180");
const distDir = join(process.cwd(), "dist");

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8"
};

function sendFile(res, filePath) {
  const ext = extname(filePath);
  const contentType = mimeTypes[ext] ?? "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": "no-store, no-cache, must-revalidate",
    Pragma: "no-cache",
    Expires: "0"
  });
  createReadStream(filePath).pipe(res);
}

createServer((req, res) => {
  const requestPath = normalize(decodeURIComponent(req.url ?? "/")).replace(/^(\.\.[/\\])+/, "");
  const isSpaRoute =
    requestPath === "/" ||
    requestPath === "/index.html" ||
    requestPath === "/editor" ||
    requestPath.startsWith("/editor?");
  const fallbackPath = join(distDir, "index.html");

  if (isSpaRoute && existsSync(fallbackPath)) {
    sendFile(res, fallbackPath);
    return;
  }

  const candidatePath = join(distDir, requestPath);

  if (existsSync(candidatePath) && statSync(candidatePath).isFile()) {
    sendFile(res, candidatePath);
    return;
  }

  if (existsSync(fallbackPath)) {
    sendFile(res, fallbackPath);
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("dist/index.html not found");
}).listen(port, host, () => {
  console.log(`Preview server ready at http://${host}:${port}`);
});
