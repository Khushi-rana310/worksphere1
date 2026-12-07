import type { Request, Response } from "express";
import { getTokenOrgId } from "../auth/middleware";

export function tokenContext(req: Request, res: Response) {
  const orgId = getTokenOrgId(req);
  if (!orgId || !req.auth) { res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Unauthorized", requestId: res.locals.requestId } }); return null; }
  return { orgId, actorId: req.auth.userId, role: req.auth.role ?? "" };
}
