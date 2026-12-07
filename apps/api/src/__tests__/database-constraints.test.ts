import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";

const prisma = new PrismaClient();

describe("database constraints", () => {
  it("rejects duplicate unique values", async () => {
    const email = `constraint-${Date.now()}@example.test`;
    const first = await prisma.user.create({ data: { email, passwordHash: "test-hash" } });
    await expect(prisma.user.create({ data: { email, passwordHash: "test-hash" } })).rejects.toMatchObject({ code: "P2002" });
    await prisma.user.delete({ where: { id: first.id } });
  });

  it("rejects a membership for a missing organization", async () => {
    const user = await prisma.user.create({ data: { email: `fk-${Date.now()}@example.test`, passwordHash: "test-hash" } });
    await expect(prisma.membership.create({ data: { userId: user.id, orgId: "00000000-0000-0000-0000-000000000000", role: "MEMBER" } })).rejects.toMatchObject({ code: "P2003" });
    await prisma.user.delete({ where: { id: user.id } });
  });
});

afterAll(async () => prisma.$disconnect());
