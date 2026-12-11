import { Router } from "express";
import { authenticate, requireRole } from "../../auth/middleware";
import { prisma } from "../../db";
import { tokenContext } from "../shared";
import { notificationQueue } from "../../jobs/notifications";
import { z } from "zod";

export function createAdminFailedJobRouter() { const r = Router(); r.use(authenticate, requireRole("OWNER"));
  r.get("/", async (req, res) => { const c = tokenContext(req, res); if (!c) return; const page = Math.max(1, Number(req.query.page ?? 1)); const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 20))); const where = { orgId: c.orgId }; const [data, total] = await Promise.all([prisma.failedJob.findMany({ where, orderBy: [{ resolvedAt: "asc" }, { failedAt: "desc" }], skip: (page - 1) * pageSize, take: pageSize }), prisma.failedJob.count({ where })]); res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } }); });
  r.post("/:id/retry", async (req, res) => { const c = tokenContext(req, res); if (!c) return; const parsed = z.string().uuid().safeParse(req.params.id); if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid failed job id", requestId: res.locals.requestId } }); const failed = await prisma.failedJob.findFirst({ where: { id: parsed.data, orgId: c.orgId } }); if (!failed) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Resource not found", requestId: res.locals.requestId } }); const retryJobId = `retry-${failed.id}`; const existing = await notificationQueue.getJob(retryJobId); if (existing) { try { await existing.remove(); } catch { /* already active/completed */ } } await notificationQueue.add(failed.name, failed.payload as never, { jobId: retryJobId, attempts: 5, backoff: { type: "exponential", delay: 1000 }, removeOnComplete: { count: 1000 }, removeOnFail: false }); const resolvedAt = new Date(); await prisma.failedJob.update({ where: { id: failed.id }, data: { resolvedAt } }); res.json({ data: { id: failed.id, resolvedAt } }); });
  return r;
}
