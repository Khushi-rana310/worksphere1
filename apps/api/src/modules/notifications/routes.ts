import { Router } from "express";
import { authenticate } from "../../auth/middleware";
import { prisma } from "../../db";
import { tokenContext } from "../shared";
import { z } from "zod";

const listSchema = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20), unread: z.enum(["true", "false"]).optional() });
export function createNotificationRouter() { const r = Router(); r.use(authenticate);
  r.get("/", async (req, res) => { const c = tokenContext(req, res); if (!c) return; const q = listSchema.safeParse(req.query); if (!q.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid pagination", requestId: res.locals.requestId } }); const where = { orgId: c.orgId, userId: c.actorId, ...(q.data.unread === "true" ? { readAt: null } : {}) }; const [data, total] = await Promise.all([prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.data.page - 1) * q.data.pageSize, take: q.data.pageSize }), prisma.notification.count({ where })]); res.json({ data, pagination: { page: q.data.page, pageSize: q.data.pageSize, total, totalPages: Math.ceil(total / q.data.pageSize) } }); });
  r.patch("/:id/read", async (req, res) => { const c = tokenContext(req, res); if (!c) return; const id = z.string().uuid().safeParse(req.params.id); if (!id.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid notification id", requestId: res.locals.requestId } }); const result = await prisma.notification.updateMany({ where: { id: id.data, orgId: c.orgId, userId: c.actorId }, data: { readAt: new Date() } }); if (!result.count) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Resource not found", requestId: res.locals.requestId } }); res.status(204).send(); });
  return r;
}
