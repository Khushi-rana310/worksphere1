import type { Prisma } from "@prisma/client";
import { prisma } from "../../db";

const select = { id: true, orgId: true, projectId: true, name: true, description: true, status: true, dueDate: true, createdAt: true, updatedAt: true } as const;
const whereFor = (orgId: string, projectId: string, id?: string) => ({ orgId, projectId, ...(id ? { id } : {}) });
export const milestoneRepository = {
  projectExists(orgId: string, projectId: string) { return prisma.project.findFirst({ where: { id: projectId, orgId }, select: { id: true } }); },
  list(orgId: string, projectId: string, args: { page: number; pageSize: number; status?: string }) { const where = whereFor(orgId, projectId); const filtered = { ...where, ...(args.status ? { status: args.status } : {}) }; return Promise.all([prisma.milestone.findMany({ where: filtered, select, orderBy: { createdAt: "desc" }, skip: (args.page - 1) * args.pageSize, take: args.pageSize }), prisma.milestone.count({ where: filtered })]); },
  get(orgId: string, projectId: string, id: string) { return prisma.milestone.findFirst({ where: whereFor(orgId, projectId, id), select }); },
  create(orgId: string, projectId: string, data: Omit<Prisma.MilestoneCreateInput, "org" | "project">) { return prisma.milestone.create({ data: { ...data, org: { connect: { id: orgId } }, project: { connect: { id: projectId } } }, select }); },
  update(orgId: string, projectId: string, id: string, data: Prisma.MilestoneUpdateInput) { return prisma.milestone.updateMany({ where: whereFor(orgId, projectId, id), data }).then(async (result) => result.count ? prisma.milestone.findFirstOrThrow({ where: whereFor(orgId, projectId, id), select }) : null); },
  delete(orgId: string, projectId: string, id: string) { return prisma.milestone.deleteMany({ where: whereFor(orgId, projectId, id) }); },
};
