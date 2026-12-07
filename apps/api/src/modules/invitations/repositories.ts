import { prisma } from "../../db";
export const invitationRepository = {
  create(orgId: string, email: string, role: "PROJECT_MANAGER" | "MEMBER" | "AUDITOR", tokenHash: string, expiresAt: Date) { return prisma.invitation.create({ data: { orgId, email, role, tokenHash, expiresAt } }); },
  findByHash(tokenHash: string) { return prisma.invitation.findUnique({ where: { tokenHash } }); },
};
