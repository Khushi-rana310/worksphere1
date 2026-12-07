import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../../db";
import { invitationRepository } from "./repositories";
function hash(token: string) { return createHash("sha256").update(token).digest("hex"); }
export const invitationService = {
  async create(orgId: string, email: string, role: "PROJECT_MANAGER" | "MEMBER" | "AUDITOR", expiresAt: Date) { const token = randomBytes(32).toString("hex"); const invitation = await invitationRepository.create(orgId, email, role, hash(token), expiresAt); // TODO: Email sending is a stub for now.
    return { invitation, token }; },
  async accept(token: string, password: string) { const invitation = await invitationRepository.findByHash(hash(token)); if (!invitation || invitation.acceptedAt || invitation.expiresAt <= new Date()) return null; return prisma.$transaction(async (tx) => { const claimed = await tx.invitation.updateMany({ where: { id: invitation.id, acceptedAt: null, expiresAt: { gt: new Date() } }, data: { acceptedAt: new Date() } }); if (claimed.count !== 1) return null; const existing = await tx.user.findUnique({ where: { email: invitation.email } }); const user = existing ?? await tx.user.create({ data: { email: invitation.email, passwordHash: await bcrypt.hash(password, 10) } }); const membership = await tx.membership.create({ data: { orgId: invitation.orgId, userId: user.id, role: invitation.role } }); return { user: { id: user.id, email: user.email }, membership }; }); },
};
