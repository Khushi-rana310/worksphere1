import { PrismaClient, MembershipRole, TaskStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const seedPassword = process.env.SEED_PASSWORD;
  if (!seedPassword || seedPassword.length < 8) {
    throw new Error("SEED_PASSWORD must be set and at least 8 characters long before running the seed.");
  }

  const passwordHash = await bcrypt.hash(seedPassword, 10);
  const roles = [MembershipRole.OWNER, MembershipRole.PROJECT_MANAGER, MembershipRole.MEMBER, MembershipRole.AUDITOR];
  await prisma.user.create({ data: { email: "platform-admin@example.test", passwordHash, isPlatformAdmin: true } });

  for (const orgNumber of [1, 2]) {
    const org = await prisma.organization.create({ data: { name: `Synthetic Organization ${orgNumber}` } });
    const users = [];
    for (const role of roles) {
      const user = await prisma.user.create({
        data: { email: `${role.toLowerCase().replaceAll("_", ".")}.org${orgNumber}@example.test`, passwordHash },
      });
      users.push(user);
      await prisma.membership.create({ data: { orgId: org.id, userId: user.id, role } });
    }
    for (let projectNumber = 1; projectNumber <= 2; projectNumber++) {
      const project = await prisma.project.create({ data: { orgId: org.id, name: `Synthetic Project ${orgNumber}.${projectNumber}`, status: "ACTIVE" } });
      for (let taskNumber = 1; taskNumber <= 5; taskNumber++) {
        await prisma.task.create({
          data: {
            orgId: org.id,
            projectId: project.id,
            title: `Synthetic Task ${orgNumber}.${projectNumber}.${taskNumber}`,
            status: taskNumber === 5 ? TaskStatus.DONE : TaskStatus.TODO,
            assigneeId: users[taskNumber % users.length].id,
          },
        });
      }
    }
  }
}

main().finally(() => prisma.$disconnect());
