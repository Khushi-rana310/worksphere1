import { Router } from "express";
import { authenticate, requireRole } from "../../auth/middleware";
import { prisma } from "../../db";
import { validationError } from "../../middleware/errors";
import { z } from "zod";
const querySchema = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });
export function createAuditEventRouter() { const r = Router(); r.get("/", authenticate, requireRole("OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"), async (req, res) => { const q = querySchema.safeParse(req.query); if (!q.success) return validationError(res, q.error); const orgId = req.auth!.orgId!; const where = { orgId }; const [data, total] = await Promise.all([prisma.auditEvent.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.data.page - 1) * q.data.pageSize, take: q.data.pageSize }), prisma.auditEvent.count({ where })]); res.json({ data, pagination: { page: q.data.page, pageSize: q.data.pageSize, total, totalPages: Math.ceil(total / q.data.pageSize) } }); }); return r; }
