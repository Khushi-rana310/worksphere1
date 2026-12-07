import type { Prisma } from "@prisma/client";
import { prisma } from "../../db";

const select = { id: true, orgId: true, name: true, description: true, status: true, createdAt: true, updatedAt: true } as const;
export const projectRepository = {
  list(orgId: string, args: { page: number; pageSize: number; status?: string }) { const where = { orgId, ...(args.status ? { status: args.status } : {}) }; return Promise.all([prisma.project.findMany({ where, select, orderBy: { createdAt: "desc" }, skip: (args.page - 1) * args.pageSize, take: args.pageSize }), prisma.project.count({ where })]); },
  get(orgId: string, id: string) { return prisma.project.findFirst({ where: { id, orgId }, select }); },
  create(orgId: string, data: Omit<Prisma.ProjectCreateInput, "org">) { return prisma.project.create({ data: { ...data, org: { connect: { id: orgId } } }, select }); },
  update(orgId: string, id: string, data: Prisma.ProjectUpdateInput) { return prisma.project.updateMany({ where: { id, orgId }, data }).then(async (result) => result.count ? prisma.project.findFirstOrThrow({ where: { id, orgId }, select }) : null); },
  delete(orgId: string, id: string) { return prisma.project.deleteMany({ where: { id, orgId } }); },
};
