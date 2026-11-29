// All /api routes: CSRF guard for writes, JSON errors, security headers, current user.

import { HttpError, error, isMutating, csrfProblem, isWebsiteRequest, withSecurityHeaders } from "../_lib/http.js";
import { currentUser } from "../_lib/session.js";

export async function onRequest(context) {
  const trusted = isWebsiteRequest(context.request);
  if (context.request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
    const path = new URL(context.request.url).pathname;
    if (!trusted || context.request.method !== "GET" ||
        !/^\/api\/(?:me|builds(?:\/[A-Za-z0-9]{1,32})?)$/.test(path)) return error(403, "forbidden");

    // Deliver one ordinary authenticated read, then close the connection.
    // Compression keeps the build listing small even without WebSocket extensions.
    const response = await handle(context);
    const payload = Response.json({status: response.status, data: await response.json()});
    const bytes = await new Response(payload.body.pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    server.send(bytes);
    server.close(1000);
    return new Response(null, {status: 101, webSocket: client});
  }
  const res = trusted && context.request.method === "OPTIONS"
    ? new Response(null, { status: 204 })
    : await handle(context);
  const out = new Response(res.body, res);
  out.headers.append("Vary", "Origin");
  if (trusted) {
    out.headers.set("Access-Control-Allow-Origin", "https://dwarfbuilds.rodi.sh");
    out.headers.set("Access-Control-Allow-Credentials", "true");
    out.headers.set("Access-Control-Allow-Headers", "Content-Type, X-Dwarfbuilds");
    out.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  }
  return out;
}

async function handle(context) {
  const { request, env } = context;
  try {
    if (isMutating(request.method)) {
      const problem = csrfProblem(request);
      if (problem) return error(403, problem);
    }
    context.data.user = await currentUser(request, env);
    const res = await context.next();
    return withSecurityHeaders(res);
  } catch (e) {
    if (e instanceof HttpError) return error(e.status, e.message);
    console.error("api error", request.method, new URL(request.url).pathname, e && e.stack ? e.stack : e);
    return error(500, "server error");
  }
}
