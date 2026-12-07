import { Router } from "express";
import { authenticate } from "../../auth/middleware";
import { prisma } from "../../db";
export function createOrganizationRouter() { const r = Router(); r.get("/me", authenticate, async (req, res) => { const orgId = req.auth?.orgId; if (!orgId) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Organization context required", requestId: res.locals.requestId } }); const organization = await prisma.organization.findFirst({ where: { id: orgId }, select: { id: true, name: true, createdAt: true, updatedAt: true } }); if (!organization) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Organization not found", requestId: res.locals.requestId } }); res.json({ data: organization }); }); return r; }
