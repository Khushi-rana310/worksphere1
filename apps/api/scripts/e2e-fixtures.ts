import { PrismaClient, MembershipRole } from "@prisma/client";

const prisma = new PrismaClient();
const roles = [MembershipRole.OWNER, MembershipRole.PROJECT_MANAGER, MembershipRole.MEMBER, MembershipRole.AUDITOR];

async function main() {
  if (!process.env.SEED_PASSWORD) throw new Error("SEED_PASSWORD must be set for e2e fixtures.");
  const organizations = await prisma.organization.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  const result = { organizations: [] as Array<{ id: string; users: Record<string, string>; projectId: string }> };
  for (const organization of organizations.slice(0, 2)) {
    const memberships = await prisma.membership.findMany({ where: { orgId: organization.id }, include: { user: true } });
    const users = Object.fromEntries(roles.map((role) => {
      const membership = memberships.find((item) => item.role === role);
      if (!membership) throw new Error(`Missing seeded ${role} user for organization ${organization.name}.`);
      return [role, membership.user.email];
    }));
    const project = await prisma.project.findFirst({ where: { orgId: organization.id }, orderBy: { createdAt: "asc" }, select: { id: true } });
    if (!project) throw new Error(`Missing seeded project for organization ${organization.name}.`);
    result.organizations.push({ id: organization.id, users, projectId: project.id });
  }
  if (result.organizations.length !== 2) throw new Error("Expected two seeded organizations for e2e fixtures.");
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
