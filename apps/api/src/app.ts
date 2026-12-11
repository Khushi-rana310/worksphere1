import cors from "cors";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import cookieParser from "cookie-parser";
import { getJwtSecret, getRedisUrl } from "./config";
import { createAuthRouter } from "./auth/routes";
import { authenticate } from "./auth/middleware";
import { prisma } from "./db";
import { createProjectRouter } from "./modules/projects/routes";
import { createMilestoneRouter } from "./modules/milestones/routes";
import { errorHandler } from "./middleware/errors";
import { createTaskRouter } from "./modules/tasks/routes";
import { createCommentRouter } from "./modules/comments/routes";
import { createTeamRouter } from "./modules/teams/routes";
import { createInvitationRouter } from "./modules/invitations/routes";
import { createOrganizationRouter } from "./modules/organizations/routes";
import { createAuditEventRouter } from "./modules/audit-events/routes";
import { createNotificationRouter } from "./modules/notifications/routes";
import { createAdminFailedJobRouter } from "./modules/failed-jobs/routes";
import { createEventsRouter } from "./modules/events/routes";
import { createAnalyticsRouter } from "./modules/analytics/routes";
import swaggerUi from "swagger-ui-express";
import { buildOpenApiDocument } from "./openapi";
import { createWebhookRouter } from "./modules/webhooks/routes";

export function createApp(options: { beforeNotFound?: (app: Express) => void; loginRateLimit?: number } = {}) {
  getJwtSecret();
  getRedisUrl();
  const app = express();
  const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";

  app.use(helmet());
  app.use(cors({ origin: webOrigin, credentials: true }));
  app.use(cookieParser());
  app.use(express.json({ limit: "1mb", verify: (req, _res, buffer) => { (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buffer); } }));
  app.use((req, res, next) => {
    const requestId = req.header("x-request-id") ?? randomUUID();
    res.setHeader("x-request-id", requestId);
    res.locals.requestId = requestId;
    next();
  });

  const openApiDocument = buildOpenApiDocument();
  app.get("/api/openapi.json", (_req, res) => res.json(openApiDocument));
  app.use("/api/docs", (_req: Request, res: Response, next: NextFunction) => {
    res.removeHeader("Content-Security-Policy");
    next();
  }, swaggerUi.serve, swaggerUi.setup(openApiDocument, { explorer: true }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/v1/auth", createAuthRouter({ loginRateLimit: options.loginRateLimit }));
  app.use("/api/v1/webhooks", createWebhookRouter());
  app.use("/api/v1/projects", createProjectRouter());
  app.use("/api/v1/projects/:projectId/milestones", createMilestoneRouter());
  app.use("/api/v1/tasks", createTaskRouter());
  app.use("/api/v1/tasks/:taskId/comments", createCommentRouter());
  app.use("/api/v1/teams", createTeamRouter());
  app.use("/api/v1/invitations", createInvitationRouter());
  app.use("/api/v1/organizations", createOrganizationRouter());
  app.use("/api/v1/audit-events", createAuditEventRouter());
  app.use("/api/v1/notifications", createNotificationRouter());
  app.use("/api/v1/admin/failed-jobs", createAdminFailedJobRouter());
  app.use("/api/v1/events", createEventsRouter());
  app.use("/api/v1/projects", createAnalyticsRouter());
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

  app.use(errorHandler);

  return app;
}
