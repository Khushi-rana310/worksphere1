import { Router, type Request, type Response } from "express";
import { authenticate, requireRole } from "../../auth/middleware";
import { getAnalyticsApiKey, getAnalyticsUrl } from "../../config";
import { prisma } from "../../db";

type AnalyticsTask = {
  taskId: string;
  assigneeId: string | null;
  status: "TODO" | "IN_PROGRESS" | "DONE";
  createdAt: string;
  completedAt: string | null;
  dueDate: string | null;
};

class AnalyticsServiceError extends Error {
  constructor(readonly kind: "unavailable" | "bad_request") { super(kind); }
}

async function postAnalytics(path: string, body: { now: string; tasks: AnalyticsTask[] }, requestId: string): Promise<unknown> {
  const url = `${getAnalyticsUrl()}/v1/analytics/${path}`;
  const apiKey = getAnalyticsApiKey();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": apiKey, "x-request-id": requestId },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) return await response.json();
      if (response.status >= 400 && response.status < 500) throw new AnalyticsServiceError("bad_request");
      if (attempt === 1) throw new AnalyticsServiceError("unavailable");
    } catch (error) {
      if (error instanceof AnalyticsServiceError && error.kind === "bad_request") throw error;
      // These calls are pure computations, so retrying a network failure or 5xx is safe.
      if (attempt === 1) throw new AnalyticsServiceError("unavailable");
    }
  }
  throw new AnalyticsServiceError("unavailable");
}

function serviceError(res: Response, requestId: string, error: unknown): void {
  const status = error instanceof AnalyticsServiceError && error.kind === "bad_request" ? 502 : 503;
  const message = status === 503 ? "Analytics service is unavailable" : "Analytics service rejected the request";
  res.status(status).json({ error: { code: status === 503 ? "ANALYTICS_UNAVAILABLE" : "ANALYTICS_BAD_REQUEST", message, requestId } });
}

export async function projectAnalytics(req: Request, res: Response): Promise<void> {
  const requestId = res.locals.requestId as string;
  const orgId = req.auth?.orgId;
  if (!orgId) {
    res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Unauthorized", requestId } });
    return;
  }
  const projectId = typeof req.params.id === "string" ? req.params.id : "";
  const project = await prisma.project.findFirst({ where: { id: projectId, orgId }, select: { id: true } });
  if (!project) {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Resource not found", requestId } });
    return;
  }
  const tasks = await prisma.task.findMany({
    where: { orgId, projectId },
    orderBy: { createdAt: "desc" },
    take: 5001,
    select: { id: true, assigneeId: true, status: true, createdAt: true, updatedAt: true, dueDate: true },
  });
  const truncated = tasks.length > 5000;
  const analyticsTasks: AnalyticsTask[] = tasks.slice(0, 5000).map((task) => ({
    taskId: task.id,
    assigneeId: task.assigneeId,
    status: task.status,
    createdAt: task.createdAt.toISOString(),
    completedAt: task.status === "DONE" ? task.updatedAt.toISOString() : null,
    dueDate: task.dueDate?.toISOString() ?? null,
  }));
  const body = { now: new Date().toISOString(), tasks: analyticsTasks };
  try {
    const [projectHealth, workload] = await Promise.all([
      postAnalytics("project-health", body, requestId),
      postAnalytics("workload", body, requestId),
    ]);
    res.json({ data: { projectHealth, workload, truncated } });
  } catch (error) {
    serviceError(res, requestId, error);
  }
}

export function createAnalyticsRouter(): Router {
  const router = Router();
  router.use(authenticate);
  router.get("/:id/analytics", requireRole("OWNER", "PROJECT_MANAGER", "AUDITOR"), projectAnalytics);
  return router;
}
