import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { getLoginRateLimit } from "../config";
import { prisma } from "../db";
import { authenticate } from "./middleware";
import { createAccessToken, createRefreshToken, hashRefreshToken } from "./tokens";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  orgId: z.string().uuid().nullable().optional(),
});
const genericLoginMessage = "Invalid email, password, or organization";
const dummyPasswordHash = bcrypt.hashSync("invalid-login-password", 10);
const refreshCookie = "refreshToken";

function userResponse(user: { id: string; email: string; isPlatformAdmin: boolean }) {
  return { id: user.id, email: user.email, isPlatformAdmin: user.isPlatformAdmin };
}

function setRefreshCookie(res: Response, value: string): void {
  res.cookie(refreshCookie, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/v1/auth",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(refreshCookie, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/v1/auth" });
}

function errorResponse(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message, requestId: res.locals.requestId } });
}

export function createAuthRouter(options: { loginRateLimit?: number } = {}): Router {
  const router = Router();
  router.post("/login", rateLimit({ windowMs: 15 * 60 * 1000, limit: getLoginRateLimit(options.loginRateLimit), standardHeaders: "draft-7", legacyHeaders: false }), async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      errorResponse(res, 400, "VALIDATION_ERROR", "Invalid request body");
      return;
    }
    const { email, password, orgId } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email }, include: { memberships: true } });
    const passwordHash = user?.passwordHash ?? dummyPasswordHash;
    const passwordMatches = await bcrypt.compare(password, passwordHash);
    const membership = orgId ? user?.memberships.find((item) => item.orgId === orgId) : undefined;
    const validLogin = Boolean(user && passwordMatches && (user.isPlatformAdmin ? !orgId || membership : membership));
    if (!validLogin || !user) {
      errorResponse(res, 401, "UNAUTHORIZED", genericLoginMessage);
      return;
    }
    const selectedMembership = orgId ? membership : undefined;
    const claims = { userId: user.id, orgId: selectedMembership?.orgId ?? null, role: selectedMembership?.role ?? null, isPlatformAdmin: user.isPlatformAdmin };
    const refresh = createRefreshToken();
    await prisma.refreshToken.create({ data: { userId: user.id, orgId: claims.orgId, familyId: refresh.familyId, tokenHash: refresh.hash, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) } });
    setRefreshCookie(res, refresh.value);
    res.json({ accessToken: createAccessToken(claims), user: userResponse(user) });
  });

  router.post("/refresh", async (req, res) => {
    const value = req.cookies?.[refreshCookie] as string | undefined;
    if (!value) {
      errorResponse(res, 401, "UNAUTHORIZED", "Unauthorized");
      return;
    }
    const hash = hashRefreshToken(value);
    const current = await prisma.refreshToken.findUnique({ where: { tokenHash: hash }, include: { user: true } });
    if (!current) {
      clearRefreshCookie(res);
      errorResponse(res, 401, "UNAUTHORIZED", "Unauthorized");
      return;
    }
    if (current.revokedAt || current.expiresAt <= new Date()) {
      await prisma.refreshToken.updateMany({ where: { familyId: current.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      clearRefreshCookie(res);
      errorResponse(res, 401, "UNAUTHORIZED", "Unauthorized");
      return;
    }
    const claimed = await prisma.refreshToken.updateMany({ where: { tokenHash: hash, revokedAt: null }, data: { revokedAt: new Date() } });
    if (claimed.count !== 1) {
      await prisma.refreshToken.updateMany({ where: { familyId: current.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      clearRefreshCookie(res);
      errorResponse(res, 401, "UNAUTHORIZED", "Unauthorized");
      return;
    }
    const membership = current.user.isPlatformAdmin || !current.orgId ? null : await prisma.membership.findUnique({ where: { userId_orgId: { userId: current.userId, orgId: current.orgId } } });
    const refresh = createRefreshToken();
    await prisma.refreshToken.create({ data: { userId: current.userId, orgId: current.orgId, familyId: current.familyId, tokenHash: refresh.hash, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) } });
    setRefreshCookie(res, refresh.value);
    res.json({ accessToken: createAccessToken({ userId: current.userId, orgId: membership?.orgId ?? null, role: membership?.role ?? null, isPlatformAdmin: current.user.isPlatformAdmin }) });
  });

  router.post("/logout", async (req, res) => {
    const value = req.cookies?.[refreshCookie] as string | undefined;
    if (value) {
      const token = await prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(value) } });
      if (token) await prisma.refreshToken.updateMany({ where: { familyId: token.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    clearRefreshCookie(res);
    res.status(204).send();
  });

  return router;
}
