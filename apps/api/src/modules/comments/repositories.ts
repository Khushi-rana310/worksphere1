import type { Prisma } from "@prisma/client";
import { prisma } from "../../db";
const select = { id: true, orgId: true, taskId: true, authorId: true, body: true, createdAt: true, updatedAt: true } as const;
export const commentRepository = {
  list(orgId: string, taskId: string, page: number, pageSize: number) { const where = { orgId, taskId }; return Promise.all([prisma.comment.findMany({ where, select, orderBy: { createdAt: "asc" }, skip: (page - 1) * pageSize, take: pageSize }), prisma.comment.count({ where })]); },
  get(orgId: string, taskId: string, id: string) { return prisma.comment.findFirst({ where: { orgId, taskId, id }, select }); },
  task(orgId: string, taskId: string) { return prisma.task.findFirst({ where: { orgId, id: taskId }, select: { id: true } }); },
  create(orgId: string, taskId: string, authorId: string, data: { body: string }) { return prisma.comment.create({ data: { ...data, org: { connect: { id: orgId } }, task: { connect: { id: taskId } }, author: { connect: { id: authorId } } }, select }); },
  update(orgId: string, taskId: string, id: string, data: Prisma.CommentUpdateInput) { return prisma.comment.updateMany({ where: { orgId, taskId, id }, data }).then(async (r) => r.count ? prisma.comment.findFirstOrThrow({ where: { orgId, taskId, id }, select }) : null); },
  delete(orgId: string, taskId: string, id: string) { return prisma.comment.deleteMany({ where: { orgId, taskId, id } }); },
};
