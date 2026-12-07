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
