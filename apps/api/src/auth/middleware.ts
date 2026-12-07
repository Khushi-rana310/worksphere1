import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken, type AuthClaims } from "./tokens";

declare global {
  namespace Express {
    interface Request {
      auth?: AuthClaims;
    }
  }
}

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const header = req.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  if (!token) {
    res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Unauthorized", requestId: res.locals.requestId } });
    return;
  }
  try {
    req.auth = verifyAccessToken(token);
    next();
  } catch {
    res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Unauthorized", requestId: res.locals.requestId } });
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth || !roles.includes(req.auth.role ?? "")) {
      res.status(403).json({ error: { code: "FORBIDDEN", message: "Forbidden", requestId: res.locals.requestId } });
      return;
    }
    next();
  };
}

// Tenant-scoped modules must read orgId from the verified token, never from the request body or query.
export function getTokenOrgId(req: Request): string | null {
  return req.auth?.orgId ?? null;
}
