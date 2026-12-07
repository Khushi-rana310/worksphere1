import cors from "cors";
import express, { type ErrorRequestHandler, type Express } from "express";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import cookieParser from "cookie-parser";
import { getJwtSecret } from "./config";
import { createAuthRouter } from "./auth/routes";
import { authenticate } from "./auth/middleware";
import { prisma } from "./db";

export function createApp(options: { beforeNotFound?: (app: Express) => void; loginRateLimit?: number } = {}) {
  getJwtSecret();
  const app = express();
  const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";

  app.use(helmet());
  app.use(cors({ origin: webOrigin, credentials: true }));
  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));
  app.use((req, res, next) => {
    const requestId = req.header("x-request-id") ?? randomUUID();
    res.setHeader("x-request-id", requestId);
    res.locals.requestId = requestId;
    next();
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/v1/auth", createAuthRouter({ loginRateLimit: options.loginRateLimit }));
  app.get("/api/v1/me", authenticate, async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.auth!.userId }, select: { id: true, email: true, isPlatformAdmin: true } });
    if (!user) {
      res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Unauthorized", requestId: res.locals.requestId } });
      return;
    }
    res.json({ user, orgId: req.auth!.orgId, role: req.auth!.role });
  });

  options.beforeNotFound?.(app);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
        requestId: res.locals.requestId,
      },
    });
  });

  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Internal server error",
        requestId: res.locals.requestId,
      },
    });
  };
  app.use(errorHandler);

  return app;
}
