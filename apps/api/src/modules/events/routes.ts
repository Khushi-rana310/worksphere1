import { Router } from "express";
import type { Request, Response } from "express";
import { authenticate } from "../../auth/middleware";
import { getTokenOrgId } from "../../auth/middleware";
import { getRedisUrl } from "../../config";
import IORedis from "ioredis";

export function createEventsRouter() { const r = Router(); r.get("/", authenticate, async (req: Request, res: Response) => { const orgId = getTokenOrgId(req); if (!orgId) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Unauthorized", requestId: res.locals.requestId } });
    // The web client will use fetch streaming instead of EventSource so the token stays in Authorization, not a query string.
    res.setHeader("Content-Type", "text/event-stream"); res.setHeader("Cache-Control", "no-cache"); res.setHeader("Connection", "keep-alive"); res.setHeader("X-Accel-Buffering", "no"); res.flushHeaders();
    const subscriber = new IORedis(getRedisUrl(), { maxRetriesPerRequest: null });
    const channel = `events:org:${orgId}`; await subscriber.subscribe(channel); const heartbeat = setInterval(() => res.write(": heartbeat\n\n"), 25000); subscriber.on("message", (_channel, message) => res.write(`data: ${message}\n\n`));
    const cleanup = () => { clearInterval(heartbeat); subscriber.unsubscribe(channel).catch(() => undefined); subscriber.quit().catch(() => undefined); }; req.on("close", cleanup);
  }); return r; }
