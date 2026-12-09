import { Router } from "express";
import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../../config/env";
import { logger } from "../../shared/utils/logger";
import { ApiError } from "../../shared/utils/api-error";
import { requireAuth } from "../../shared/middleware/auth.middleware";

/**
 * SSE log tail consumed by the frontend LogPanel.
 *
 *   POST /api/v1/logs/stream-ticket   (Authorization: Bearer <jwt>)
 *     -> { success, data: { streamUrl: "http://host/api/v1/logs/stream?ticket=..." } }
 *   GET  /api/v1/logs/stream?ticket=...
 *     -> text/event-stream of `data: {"message":"...","level":"info"}`
 *
 * EventSource cannot send an Authorization header, so the panel first mints a
 * short-lived, single-use ticket (default 30s) and opens the stream with it.
 * The ticket is a JWT signed with the same secret as access tokens but carries
 * `purpose: "log-stream"` — it can never be replayed as a login token.
 */
const router = Router();

const TICKET_PURPOSE = "log-stream";
const HEARTBEAT_MS = 15_000;
/** Cap simultaneous tails so a reconnect loop cannot pin a CPU core. */
const MAX_STREAMS = 25;
/** jti -> expiry epoch ms. Tickets are single-use; consumed on connect. */
const consumedTickets = new Map<string, number>();

function pruneConsumed(): void {
  const now = Date.now();
  for (const [jti, exp] of consumedTickets) {
    if (exp <= now) consumedTickets.delete(jti);
  }
}

interface StreamTicketPayload extends jwt.JwtPayload {
  sub: string;
  purpose?: string;
  jti?: string;
}

/* ------------------------------ issue ticket ------------------------------ */

router.post("/logs/stream-ticket", requireAuth, (req: Request, res: Response) => {
  const jti = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const ttlMs = env.logStreamTicketTtlMs;
  const ticket = jwt.sign(
    { sub: req.user!.id, email: req.user!.email, purpose: TICKET_PURPOSE, jti },
    env.jwtSecret,
    { expiresIn: Math.max(1, Math.round(ttlMs / 1000)) }
  );

  // Absolute URL on the same host the browser used (protocol/host from the
  // request) — the panel runs on a different origin than the API.
  const origin = `${req.protocol}://${req.get("host")}`;
  res.status(200).json({
    success: true,
    data: {
      streamUrl: `${origin}/api/v1/logs/stream?ticket=${encodeURIComponent(ticket)}`,
      expiresInMs: ttlMs
    }
  });
});

/* --------------------------------- stream --------------------------------- */

/** Maps a formatted logger line ("2026-… [WARN] msg {…}") to the level the
 *  LogPanel colours with; anything unknown is shown as info. */
function levelOf(line: string): string {
  const match = /\[(DEBUG|INFO|WARN|ERROR)\]/.exec(line);
  const level = match?.[1]?.toLowerCase();
  if (level === "warn") return "warn";
  if (level === "error") return "error";
  return "info";
}

router.get("/logs/stream", (req: Request, res: Response) => {
  const ticket = String(req.query.ticket ?? "");
  if (!ticket) throw ApiError.unauthorized("Missing stream ticket");

  let payload: StreamTicketPayload;
  try {
    payload = jwt.verify(ticket, env.jwtSecret) as StreamTicketPayload;
  } catch {
    throw ApiError.unauthorized("Invalid or expired stream ticket");
  }
  if (payload.purpose !== TICKET_PURPOSE || !payload.jti || !payload.sub) {
    throw ApiError.unauthorized("Invalid stream ticket");
  }

  pruneConsumed();
  if (consumedTickets.has(payload.jti)) {
    throw ApiError.unauthorized("Stream ticket already used — request a new one");
  }
  consumedTickets.set(payload.jti, Date.now() + env.logStreamTicketTtlMs);

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // never buffer behind nginx
  res.flushHeaders?.();

  const send = (payload: object): void => {
    if (res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  // announce the connection so the panel shows something immediately
  send({ message: "Log stream connected", level: "ok" });

  const unsubscribe = logger.subscribe((line) => send({ message: line, level: levelOf(line) }));
  const heartbeat = setInterval(() => {
    if (res.writableEnded) return;
    res.write(": ping\n\n"); // comment frame keeps proxies from idling out
  }, HEARTBEAT_MS);

  const close = (): void => {
    clearInterval(heartbeat);
    unsubscribe();
    if (!res.writableEnded) res.end();
  };
  req.on("close", close);
  res.on("close", close);
  res.on("error", close);

  logger.debug("logs: SSE tail opened", { user: payload.sub });
});

export default router;
