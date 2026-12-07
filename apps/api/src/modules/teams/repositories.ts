import { prisma } from "../../db";
const select = { id: true, orgId: true, name: true, createdAt: true, updatedAt: true, members: { select: { userId: true } } } as const;
export const teamRepository = {
  list(orgId: string, page: number, pageSize: number) { const where = { orgId }; return Promise.all([prisma.team.findMany({ where, select, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }), prisma.team.count({ where })]); },
  get(orgId: string, id: string) { return prisma.team.findFirst({ where: { orgId, id }, select }); },
  usersInOrg(orgId: string, userIds: string[]) { return prisma.membership.findMany({ where: { orgId, userId: { in: userIds } }, select: { userId: true } }); },
  async create(orgId: string, name: string, memberIds: string[]) { const team = await prisma.team.create({ data: { name, orgId }, select: { id: true } }); if (memberIds.length) await prisma.teamMember.createMany({ data: memberIds.map((userId) => ({ orgId, teamId: team.id, userId })) }); return prisma.team.findFirstOrThrow({ where: { orgId, id: team.id }, select }); },
  update(orgId: string, id: string, name: string) { return prisma.team.updateMany({ where: { orgId, id }, data: { name } }).then(async (r) => r.count ? prisma.team.findFirstOrThrow({ where: { orgId, id }, select }) : null); },
  delete(orgId: string, id: string) { return prisma.team.deleteMany({ where: { orgId, id } }); },
  addMember(orgId: string, teamId: string, userId: string) { return prisma.teamMember.create({ data: { orgId, teamId, userId } }); },
  removeMember(orgId: string, teamId: string, userId: string) { return prisma.teamMember.deleteMany({ where: { orgId, teamId, userId } }); },
};
