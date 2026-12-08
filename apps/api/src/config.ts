export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be set and at least 32 characters long.");
  }
  return secret;
}

export function getLoginRateLimit(override?: number): number {
  return override ?? Number(process.env.AUTH_LOGIN_RATE_LIMIT ?? 10);
}

export function getRedisUrl(): string {
  const value = process.env.REDIS_URL;
  if (!value) throw new Error("REDIS_URL must be set for background jobs and realtime events.");
  try { new URL(value); } catch { throw new Error("REDIS_URL must be a valid Redis URL."); }
  return value;
}

export function getAnalyticsUrl(): string {
  const value = process.env.ANALYTICS_URL ?? "http://localhost:8000";
  try { new URL(value); } catch { throw new Error("ANALYTICS_URL must be a valid URL."); }
  return value.replace(/\/$/, "");
}

export function getAnalyticsApiKey(): string {
  const value = process.env.ANALYTICS_API_KEY;
  if (!value || value.length < 32) {
    throw new Error("ANALYTICS_API_KEY must be set and at least 32 characters long.");
  }
  return value;
}
