require("dotenv").config();

const http = require("http");
const zlib = require("zlib");
const mongoose = require("mongoose");
const { ApolloServer, HeaderMap } = require("@apollo/server");
const {
  ApolloServerPluginDrainHttpServer,
} = require("@apollo/server/plugin/drainHttpServer");
const { createHandler: createSseHandler } = require("graphql-sse/lib/use/http");

const connectDB = require("./config/database");
const User = require("./models/User");
const Task = require("./models/Task");
const DailyWorkEntry = require("./models/DailyWorkEntry");
const NoteTaskLink = require("./models/NoteTaskLink");
const schema = require("./graphql/schema");
const { requireAuth } = require("./graphql/auth");

const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MB

const DEFAULT_ALLOWED_ORIGINS = [
  "https://activity-tracker-opal.vercel.app",
  "http://localhost:5173",
  "https://studio.apollographql.com",
  "https://sandbox.embed.apollographql.com",
];

function getAllowedOrigins() {
  const rawEnvOrigins = [
    process.env.FRONTEND_URL,
    process.env.APOLLO_STUDIO_ORIGIN,
  ]
    .filter(Boolean)
    .join(",");

  const envOrigins = rawEnvOrigins
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...envOrigins]));
}

function applySecurityAndCorsHeaders(req, res, allowedOrigins) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");

  const requestOrigin = req.headers.origin
    ? req.headers.origin.trim().replace(/\/+$/, "")
    : null;

  if (!requestOrigin) {
    return true;
  }

  console.log("CORS Request Origin:", requestOrigin);
  console.log("CORS Allowed Origins:", allowedOrigins);
  console.log("CORS Origin Accepted:", allowedOrigins.includes(requestOrigin));

  if (allowedOrigins.includes(requestOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", requestOrigin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, Accept, Cache-Control, Last-Event-ID, apollographql-client-name, apollographql-client-version, x-apollo-operation-name, apollo-require-preflight"
    );
    res.setHeader("Access-Control-Max-Age", "86400");
    return true;
  }

  return false;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const method = (req.method || "GET").toUpperCase();
    if (method === "GET" || method === "HEAD") {
      resolve(undefined);
      return;
    }

    if (req.body !== undefined) {
      if (Buffer.isBuffer(req.body)) {
        const raw = req.body.toString("utf8").replace(/^\uFEFF/, "").trim();
        if (!raw) {
          resolve(undefined);
          return;
        }
        const contentType = (req.headers["content-type"] || "").toLowerCase();
        if (contentType.includes("application/graphql")) {
          resolve({ query: raw });
          return;
        }
        try {
          resolve(JSON.parse(raw));
        } catch {
          const err = new Error("Invalid JSON request body.");
          err.statusCode = 400;
          reject(err);
        }
        return;
      }

      if (typeof req.body === "string") {
        const raw = req.body.replace(/^\uFEFF/, "").trim();
        if (!raw) {
          resolve(undefined);
          return;
        }
        const contentType = (req.headers["content-type"] || "").toLowerCase();
        if (contentType.includes("application/graphql")) {
          resolve({ query: raw });
          return;
        }
        try {
          resolve(JSON.parse(raw));
        } catch {
          const err = new Error("Invalid JSON request body.");
          err.statusCode = 400;
          reject(err);
        }
        return;
      }

      resolve(req.body);
      return;
    }

    const chunks = [];
    let bytes = 0;
    let settled = false;

    const fail = (message, statusCode) => {
      if (settled) {
        return;
      }
      settled = true;
      const err = new Error(message);
      err.statusCode = statusCode;
      reject(err);
    };

    req.on("data", (chunk) => {
      if (settled) {
        return;
      }
      const buf = Buffer.isBuffer(chunk)
        ? chunk
        : Buffer.from(String(chunk), "utf8");
      bytes += buf.length;
      if (bytes > MAX_BODY_BYTES) {
        fail("Request body too large.", 413);
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.once("error", (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    req.once("end", () => {
      if (settled) {
        return;
      }
      settled = true;

      if (chunks.length === 0) {
        resolve(undefined);
        return;
      }

      let buffer = Buffer.concat(chunks);
      const encoding = (req.headers["content-encoding"] || "")
        .toLowerCase()
        .trim();

      try {
        if (encoding === "gzip") {
          buffer = zlib.gunzipSync(buffer);
        } else if (encoding === "deflate") {
          buffer = zlib.inflateSync(buffer);
        } else if (encoding === "br") {
          buffer = zlib.brotliDecompressSync(buffer);
        }
      } catch {
        const err = new Error("Invalid compressed request body.");
        err.statusCode = 400;
        reject(err);
        return;
      }

      const raw = buffer.toString("utf8").replace(/^\uFEFF/, "").trim();
      if (!raw) {
        resolve(undefined);
        return;
      }

      const contentType = (req.headers["content-type"] || "").toLowerCase();
      if (contentType.includes("application/graphql")) {
        resolve({ query: raw });
        return;
      }

      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error("Invalid JSON request body.");
        err.statusCode = 400;
        reject(err);
      }
    });
  });
}

function buildApolloHeaders(req) {
  const headers = new HeaderMap();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value !== undefined) {
      headers.set(key, Array.isArray(value) ? value.join(", ") : value);
    }
  }
  return headers;
}

function resolveNormalizedRequestUrl(rawUrl) {
  const parsed = new URL(rawUrl || "/", "http://localhost");
  const rewrittenPath = parsed.searchParams.get("__pathname");
  if (rewrittenPath !== null) {
    parsed.searchParams.delete("__pathname");
  }

  let pathname = rewrittenPath !== null ? rewrittenPath : parsed.pathname;
  if (pathname) {
    pathname = pathname.replace(/\/{2,}/g, "/");
    if (!pathname.startsWith("/")) {
      pathname = `/${pathname}`;
    }
  }
  if (!pathname) {
    pathname = "/";
  }

  const qs = parsed.searchParams.toString();
  const search = qs ? `?${qs}` : "";
  return {
    pathname,
    search,
    normalizedUrl: `${pathname}${search}`,
    rewrittenPath,
  };
}

function logVercelDiagnostic(req) {
  try {
    const rawUrl = req.url || "/";
    const parsedRaw = new URL(rawUrl, "http://localhost");
    const safeQueryParams = {};
    for (const [key, value] of parsedRaw.searchParams.entries()) {
      const lower = key.toLowerCase();
      if (
        lower.includes("token") ||
        lower.includes("password") ||
        lower.includes("secret") ||
        lower.includes("auth")
      ) {
        safeQueryParams[key] = "[REDACTED]";
      } else {
        safeQueryParams[key] = value;
      }
    }

    const resolved = resolveNormalizedRequestUrl(rawUrl);
    console.log(
      "[VercelDiagnostic]",
      JSON.stringify({
        method: (req.method || "GET").toUpperCase(),
        incomingUrl: rawUrl.split("?")[0],
        originalUrl: req.originalUrl || null,
        queryParams: safeQueryParams,
        __pathname: resolved.rewrittenPath,
        resolvedPathname: resolved.pathname,
        normalizedUrl: resolved.normalizedUrl,
      })
    );
  } catch (err) {
    console.warn("[VercelDiagnostic] Failed to inspect request URL:", err.message);
  }
}

function attachResponseDiagnosticLogging(req, res) {
  const method = (req.method || "GET").toUpperCase();
  if (method !== "OPTIONS" && method !== "POST") {
    return;
  }
  if (typeof res.once !== "function") {
    return;
  }

  res.once("finish", () => {
    try {
      const rawHeaders =
        typeof res.getHeaders === "function" ? res.getHeaders() : {};
      const safeHeaderKeys = [
        "access-control-allow-origin",
        "access-control-allow-methods",
        "access-control-allow-headers",
        "access-control-allow-credentials",
        "access-control-max-age",
        "vary",
        "content-type",
        "location",
      ];
      const responseHeaders = {};
      for (const key of safeHeaderKeys) {
        if (rawHeaders[key] !== undefined) {
          responseHeaders[key] = rawHeaders[key];
        }
      }

      console.log(
        "[VercelResponseDiagnostic]",
        JSON.stringify({
          method,
          statusCode: res.statusCode,
          headers: responseHeaders,
        })
      );
    } catch (err) {
      console.warn(
        "[VercelResponseDiagnostic] Failed to inspect response headers:",
        err.message
      );
    }
  });
}

function handleCorsAndPreflight(req, res, allowedOrigins) {
  const originAllowed = applySecurityAndCorsHeaders(req, res, allowedOrigins);

  if (!originAllowed) {
    res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "CORS origin not allowed." }));
    return { handled: true };
  }

  if ((req.method || "").toUpperCase() === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return { handled: true };
  }

  return { handled: false };
}

function validateRequiredEnv() {
  const missing = [];
  if (!process.env.MONGODB_URI) {
    missing.push("MONGODB_URI");
  }
  if (!process.env.JWT_SECRET) {
    missing.push("JWT_SECRET");
  }
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}`
    );
  }
}

let runtimePromise = null;

async function initializeRuntime(httpServer = null) {
  if (runtimePromise) {
    return runtimePromise;
  }

  runtimePromise = (async () => {
    validateRequiredEnv();
    await connectDB();
    await User.backfillMissingAvatarIds();
    await Task.backfillTaskNormalizedTitles();
    await DailyWorkEntry.backfillNormalizedDescriptions();
    await NoteTaskLink.migrateLegacyNoteTaskLinks();

    const allowedOrigins = getAllowedOrigins();
    const activeSseResponses = new Set();
    const isProduction = process.env.NODE_ENV === "production";

    const sseHandler = createSseHandler({
      schema,
      authenticate: () => null, // Enforce distinct connection mode; never read JWT from URL params
      onConnect: async (req) => {
        try {
          await requireAuth({ req: req.raw });
        } catch (error) {
          const code = error.extensions?.code;
          const status = code === "FORBIDDEN" ? 403 : 401;
          return [
            JSON.stringify({
              errors: [
                {
                  message: error.message || "Authentication required.",
                  extensions: { code: code || "UNAUTHENTICATED" },
                },
              ],
            }),
            {
              status,
              statusText: status === 403 ? "Forbidden" : "Unauthorized",
              headers: { "content-type": "application/json; charset=utf-8" },
            },
          ];
        }
      },
      context: (req) => ({ req: req.raw }),
    });

    const plugins = httpServer
      ? [ApolloServerPluginDrainHttpServer({ httpServer })]
      : [];

    const apolloServer = new ApolloServer({
      schema,
      introspection: process.env.DISABLE_INTROSPECTION !== "true",
      formatError: (formattedError) => {
        if (
          isProduction &&
          formattedError.extensions?.code === "INTERNAL_SERVER_ERROR"
        ) {
          return {
            message: "Internal server error.",
            extensions: { code: "INTERNAL_SERVER_ERROR" },
          };
        }
        return formattedError;
      },
      plugins,
    });

    await apolloServer.start();

    const requestHandler = async (req, res, skipCorsCheck = false) => {
      if (!skipCorsCheck) {
        const preflight = handleCorsAndPreflight(req, res, allowedOrigins);
        if (preflight.handled) {
          return;
        }
      }

      let resolvedUrl;
      try {
        resolvedUrl = resolveNormalizedRequestUrl(req.url);
      } catch {
        res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "Invalid request URL." }));
        return;
      }

      const { pathname, search, normalizedUrl } = resolvedUrl;

      if (pathname === "/health") {
        const dbConnected = mongoose.connection.readyState === 1;
        res.writeHead(dbConnected ? 200 : 503, {
          "Content-Type": "application/json; charset=utf-8",
        });
        res.end(
          JSON.stringify({
            status: dbConnected ? "ok" : "degraded",
            database: dbConnected ? "connected" : "disconnected",
          })
        );
        return;
      }

      if (pathname === "/graphql/stream") {
        req.url = normalizedUrl;
        // Disable socket timeouts for long-lived SSE streams when running on persistent Node
        if (typeof req.setTimeout === "function") {
          req.setTimeout(0);
        }
        if (typeof res.setTimeout === "function") {
          res.setTimeout(0);
        }
        activeSseResponses.add(res);
        res.once("close", () => {
          activeSseResponses.delete(res);
        });

        try {
          await sseHandler(req, res);
        } catch (error) {
          console.error("SSE handler error:", error.message);
          if (!res.headersSent) {
            res.writeHead(500, {
              "Content-Type": "application/json; charset=utf-8",
            });
            res.end(JSON.stringify({ error: "Internal SSE server error." }));
          } else if (!res.writableEnded) {
            res.end();
          }
        }
        return;
      }

      if (pathname === "/graphql" || pathname === "/") {
        try {
          const body = await readJsonBody(req);
          const httpGraphQLRequest = {
            method: (req.method || "GET").toUpperCase(),
            headers: buildApolloHeaders(req),
            search,
            body,
          };

          const httpGraphQLResponse =
            await apolloServer.executeHTTPGraphQLRequest({
              httpGraphQLRequest,
              context: async () => ({ req }),
            });

          for (const [key, value] of httpGraphQLResponse.headers) {
            if (key.toLowerCase() === "vary") {
              const existingVary = String(res.getHeader("Vary") || "");
              const combined = Array.from(
                new Set(
                  `${existingVary},${value}`
                    .split(",")
                    .map((v) => v.trim())
                    .filter(Boolean)
                )
              ).join(", ");
              res.setHeader("Vary", combined);
            } else {
              res.setHeader(key, value);
            }
          }

          res.statusCode = httpGraphQLResponse.status || 200;

          if (httpGraphQLResponse.body.kind === "complete") {
            res.end(httpGraphQLResponse.body.string);
            return;
          }

          for await (const chunk of httpGraphQLResponse.body.asyncIterator) {
            res.write(chunk);
          }
          res.end();
        } catch (error) {
          const statusCode = error.statusCode || 500;
          if (!res.headersSent) {
            res.writeHead(statusCode, {
              "Content-Type": "application/json; charset=utf-8",
            });
          }
          res.end(
            JSON.stringify({
              errors: [{ message: error.message || "Internal server error." }],
            })
          );
        }
        return;
      }

      res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "Not Found" }));
    };

    return {
      apolloServer,
      activeSseResponses,
      requestHandler,
    };
  })().catch((error) => {
    runtimePromise = null;
    throw error;
  });

  return runtimePromise;
}

const vercelHandler = async (req, res) => {
  logVercelDiagnostic(req);
  attachResponseDiagnosticLogging(req, res);

  const preflight = handleCorsAndPreflight(req, res, getAllowedOrigins());
  if (preflight.handled) {
    return;
  }

  try {
    const { requestHandler } = await initializeRuntime();
    await requestHandler(req, res, true);
  } catch (error) {
    console.error("Serverless request initialization failed:", error.message);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
    }
    res.end(
      JSON.stringify({
        error: "Backend service unavailable.",
      })
    );
  }
};

const startServer = async () => {
  try {
    let runtime = null;

    const httpServer = http.createServer(async (req, res) => {
      if (!runtime) {
        res.writeHead(503, {
          "Content-Type": "application/json; charset=utf-8",
        });
        res.end(
          JSON.stringify({
            errors: [{ message: "Server is starting. Please retry shortly." }],
          })
        );
        return;
      }
      await runtime.requestHandler(req, res);
    });

    // Prevent Node's default 5-minute requestTimeout from dropping long-lived SSE connections
    httpServer.requestTimeout = 0;
    httpServer.keepAliveTimeout = 65000;
    httpServer.headersTimeout = 66000;

    runtime = await initializeRuntime(httpServer);

    const port = Number(process.env.PORT) || 4000;
    await new Promise((resolve) => {
      httpServer.listen({ port }, resolve);
    });

    console.log(`GraphQL Server running at http://localhost:${port}/graphql`);
    console.log(
      `GraphQL SSE Stream running at http://localhost:${port}/graphql/stream`
    );

    let shuttingDown = false;
    const shutdown = async (signal) => {
      if (shuttingDown) {
        return;
      }
      shuttingDown = true;
      console.log(`Received ${signal}. Shutting down gracefully...`);

      for (const sseRes of runtime.activeSseResponses) {
        if (!sseRes.writableEnded) {
          sseRes.end();
        }
      }
      runtime.activeSseResponses.clear();

      try {
        await runtime.apolloServer.stop();
        if (mongoose.connection.readyState !== 0) {
          await mongoose.disconnect();
        }
        process.exit(0);
      } catch (err) {
        console.error("Error during graceful shutdown:", err);
        process.exit(1);
      }
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  startServer();
}

module.exports = vercelHandler;
module.exports.startServer = startServer;
module.exports.initializeRuntime = initializeRuntime;
