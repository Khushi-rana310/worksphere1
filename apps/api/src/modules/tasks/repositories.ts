import type { Prisma } from "@prisma/client";
import { prisma } from "../../db";
const select = { id: true, orgId: true, projectId: true, milestoneId: true, parentTaskId: true, title: true, description: true, status: true, assigneeId: true, dueDate: true, version: true, createdAt: true, updatedAt: true } as const;
type Db = Prisma.TransactionClient | typeof prisma;
export const taskRepository = {
  list(orgId: string, args: { page: number; pageSize: number; projectId?: string; milestoneId?: string; parentTaskId?: string; status?: "TODO" | "IN_PROGRESS" | "DONE"; assigneeId?: string }) { const where = { orgId, ...args.projectId && { projectId: args.projectId }, ...args.milestoneId && { milestoneId: args.milestoneId }, ...args.parentTaskId && { parentTaskId: args.parentTaskId }, ...args.status && { status: args.status }, ...args.assigneeId && { assigneeId: args.assigneeId } }; return Promise.all([prisma.task.findMany({ where, select, orderBy: { createdAt: "desc" }, skip: (args.page - 1) * args.pageSize, take: args.pageSize }), prisma.task.count({ where })]); },
  get(orgId: string, id: string) { return prisma.task.findFirst({ where: { orgId, id }, select }); },
  project(orgId: string, id: string) { return prisma.project.findFirst({ where: { orgId, id }, select: { id: true } }); },
  milestone(orgId: string, id: string) { return prisma.milestone.findFirst({ where: { orgId, id }, select: { id: true, projectId: true } }); },
  parent(orgId: string, id: string) { return prisma.task.findFirst({ where: { orgId, id }, select: { id: true, projectId: true } }); },
  assignee(orgId: string, id: string) { return prisma.membership.findUnique({ where: { userId_orgId: { userId: id, orgId } }, select: { userId: true } }); },
  async create(db: Db, orgId: string, data: Prisma.TaskUncheckedCreateInput) { return db.task.create({ data: { ...data, orgId }, select }); },
  async update(db: Db, orgId: string, id: string, data: Prisma.TaskUpdateInput) { const result = await db.task.updateMany({ where: { orgId, id }, data }); return result.count ? db.task.findFirstOrThrow({ where: { orgId, id }, select }) : null; },
  delete(orgId: string, id: string) { return prisma.task.deleteMany({ where: { orgId, id } }); },
  activity(orgId: string, taskId: string, args: { page: number; pageSize: number }) {
    const where = { orgId, taskId };
    return Promise.all([
      prisma.activityEntry.findMany({ where, orderBy: { createdAt: "desc" }, skip: (args.page - 1) * args.pageSize, take: args.pageSize }),
      prisma.activityEntry.count({ where }),
    ]);
  },
};
