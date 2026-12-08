const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");
const https = require("node:https");

const productionApi = "https://api.hand2mart.com";
const config = getDefaultConfig(__dirname);
const requestHeaders = [
  "accept", "authorization", "cache-control", "content-length", "content-type",
  "range", "x-requested-with", "x-user-id",
];
const responseHeaders = [
  "cache-control", "content-disposition", "content-encoding", "content-length",
  "content-range", "content-type", "retry-after", "ratelimit-reset", "x-page-count", "x-total-count",
];

config.server.enhanceMiddleware = (metroMiddleware) => (req, res, next) => {
  if (!req.url?.startsWith("/api/")) return metroMiddleware(req, res, next);

  // Forward only requests from the local preview, to a fixed HTTPS origin.
  const host = req.headers.host;
  const origin = req.headers.origin;
  if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host || "")
    || (origin && origin !== `http://${host}` && origin !== `https://${host}`)
    || req.headers["sec-fetch-site"] === "cross-site") {
    res.writeHead(403).end();
    return;
  }

  const target = new URL(req.url, productionApi);
  if (target.origin !== productionApi || !target.pathname.startsWith("/api/")) {
    res.writeHead(400).end();
    return;
  }

  const headers = Object.fromEntries(requestHeaders
    .filter((name) => req.headers[name] !== undefined)
    .map((name) => [name, req.headers[name]]));
  const upstream = https.request(target, { method: req.method, headers, timeout: 100_000 }, (reply) => {
    for (const name of responseHeaders) {
      if (reply.headers[name] !== undefined) res.setHeader(name, reply.headers[name]);
    }
    res.writeHead(reply.statusCode || 502);
    reply.on("error", () => res.destroy());
    reply.pipe(res);
  });
  upstream.on("timeout", () => upstream.destroy(new Error("Production API timed out")));
  upstream.on("error", () => {
    if (res.headersSent) return res.destroy();
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: false, error: "Could not reach the Hand2Mart API." }));
  });
  res.on("close", () => {
    if (!res.writableEnded) upstream.destroy();
  });
  req.pipe(upstream);
};

module.exports = withNativeWind(config, { input: "./global.css" });
