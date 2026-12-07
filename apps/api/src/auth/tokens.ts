import { createHash, randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "../config";

export type AuthClaims = {
  userId: string;
  orgId: string | null;
  role: string | null;
  isPlatformAdmin: boolean;
};

export function createAccessToken(claims: AuthClaims): string {
  return jwt.sign(claims, getJwtSecret(), { expiresIn: "15m" });
}

export function verifyAccessToken(token: string): AuthClaims {
  const payload = jwt.verify(token, getJwtSecret());
  if (!payload || typeof payload === "string" || typeof payload.userId !== "string" ||
      (payload.orgId !== null && typeof payload.orgId !== "string") ||
      (payload.role !== null && typeof payload.role !== "string") ||
      typeof payload.isPlatformAdmin !== "boolean") {
    throw new Error("Invalid access token claims");
  }
  return {
    userId: payload.userId,
    orgId: payload.orgId,
    role: payload.role,
    isPlatformAdmin: payload.isPlatformAdmin,
  };
}

export function createRefreshToken(): { value: string; hash: string; familyId: string } {
  const value = randomBytes(48).toString("hex");
  return { value, hash: hashRefreshToken(value), familyId: randomUUID() };
}

export function hashRefreshToken(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
