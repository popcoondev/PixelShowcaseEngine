import { createServer } from "node:http";

const listenHost = "127.0.0.1";
const listenPort = Number(process.argv[2] ?? "4181");
const targetHost = "127.0.0.1";
const targetPort = Number(process.argv[3] ?? "4180");
const username = process.argv[4] ?? "pixel";
const password = process.argv[5] ?? "showcase";
const expectedAuth = `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;

function resolveUpstreamPath(requestUrl = "/") {
  if (requestUrl === "/" || requestUrl.startsWith("/editor")) {
    return "/index.html";
  }

  return requestUrl;
}

function unauthorized(res) {
  res.writeHead(401, {
    "Content-Type": "text/plain; charset=utf-8",
    "WWW-Authenticate": 'Basic realm="Pixel Showcase Engine"'
  });
  res.end("Authentication required");
}

const server = createServer((req, res) => {
  if (req.headers.authorization !== expectedAuth) {
    unauthorized(res);
    return;
  }

  const upstreamPath = resolveUpstreamPath(req.url ?? "/");

  const upstream = fetch(`http://${targetHost}:${targetPort}${upstreamPath}`, {
    method: req.method,
    headers: req.headers,
    body:
      req.method === "GET" || req.method === "HEAD"
        ? undefined
        : req
  }).catch((error) => {
    res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`Upstream error: ${String(error)}`);
  });

  Promise.resolve(upstream).then(async (response) => {
    if (!response) {
      return;
    }

    res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
    if (!response.body) {
      res.end();
      return;
    }

    for await (const chunk of response.body) {
      res.write(chunk);
    }
    res.end();
  });
});

server.listen(listenPort, listenHost, () => {
  console.log(
    `Basic auth proxy ready at http://${listenHost}:${listenPort} -> http://${targetHost}:${targetPort}`
  );
  console.log(`Username: ${username}`);
  console.log(`Password: ${password}`);
});
