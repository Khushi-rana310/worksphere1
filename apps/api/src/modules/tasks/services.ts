import { Prisma } from "@prisma/client";
import { prisma } from "../../db";
import { taskRepository } from "./repositories";
import { enqueueTaskNotification, publishTaskEvent } from "../../jobs/notifications";

type UpdateData = { title?: string; description?: string | null; status?: "TODO" | "IN_PROGRESS" | "DONE"; assigneeId?: string | null; dueDate?: Date | null; milestoneId?: string; parentTaskId?: string | null };
const taskSelect = { id: true, orgId: true, projectId: true, milestoneId: true, parentTaskId: true, title: true, description: true, status: true, assigneeId: true, dueDate: true, version: true, createdAt: true, updatedAt: true } as const;
function jsonValue(value: unknown): Prisma.InputJsonValue | null { return value instanceof Date ? value.toISOString() : value as Prisma.InputJsonValue | null; }
function equalValue(left: unknown, right: unknown) { return left instanceof Date && right instanceof Date ? left.getTime() === right.getTime() : left === right; }
function isWriteConflict(error: unknown) { return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034"; }
async function validateRelations(db: Prisma.TransactionClient | typeof prisma, orgId: string, data: { projectId: string; milestoneId?: string | null; parentTaskId?: string | null; assigneeId?: string | null }) {
  const project = await db.project.findFirst({ where: { orgId, id: data.projectId }, select: { id: true } });
  if (!project) return "Project not found";
  if (data.milestoneId) { const milestone = await db.milestone.findFirst({ where: { orgId, id: data.milestoneId }, select: { projectId: true } }); if (!milestone || milestone.projectId !== data.projectId) return "Milestone must belong to the project"; }
  if (data.parentTaskId) { const parent = await db.task.findFirst({ where: { orgId, id: data.parentTaskId }, select: { projectId: true } }); if (!parent || parent.projectId !== data.projectId) return "Parent task must belong to the project"; }
  if (data.assigneeId && !(await db.membership.findUnique({ where: { userId_orgId: { userId: data.assigneeId, orgId } }, select: { userId: true } }))) return "Assignee must be a member of the organization";
  return null;
}
export const taskService = {
  list(orgId: string, args: Parameters<typeof taskRepository.list>[1]) { return taskRepository.list(orgId, args); },
  get(orgId: string, id: string) { return taskRepository.get(orgId, id); },
  async create(orgId: string, actorId: string, data: Prisma.TaskCreateInput & { projectId: string; milestoneId?: string; parentTaskId?: string | null; assigneeId?: string | null }, requestId?: string) {
    const invalid = await validateRelations(prisma, orgId, data); if (invalid) return { error: invalid } as const;
    const task = await prisma.$transaction(async (tx) => { const task = await tx.task.create({ data: { ...data, orgId } as Prisma.TaskUncheckedCreateInput, select: taskSelect }); await tx.activityEntry.create({ data: { orgId, taskId: task.id, actorId, type: "TASK_CREATED", changes: {}, fromVersion: null, toVersion: task.version } }); return task; });
    await afterTaskCommit(task, actorId, "TASK_CREATED", requestId);
    return { task } as const;
  },
  async update(orgId: string, actorId: string, role: string, id: string, clientVersion: number, data: UpdateData, requestId?: string) {
    try {
      const result = await prisma.$transaction(async (tx) => {
        const current = await tx.task.findFirst({ where: { orgId, id }, select: taskSelect });
        if (!current) return { kind: "not_found" } as const;
        if (role === "MEMBER" && current.assigneeId !== actorId) return { kind: "forbidden" } as const;
        if (current.version !== clientVersion) return { kind: "conflict", currentTask: current } as const;
        const fields = Object.keys(data) as (keyof UpdateData)[];
        const changes = Object.fromEntries(fields.filter((field) => !equalValue(current[field], data[field])).map((field) => [field, { from: jsonValue(current[field]), to: jsonValue(data[field]) }])) as Record<string, { from: Prisma.InputJsonValue | null; to: Prisma.InputJsonValue | null }>;
        if (!Object.keys(changes).length) return { kind: "success", task: current } as const;
        const invalid = await validateRelations(tx, orgId, { projectId: current.projectId, milestoneId: data.milestoneId === undefined ? current.milestoneId : data.milestoneId, parentTaskId: data.parentTaskId === undefined ? current.parentTaskId : data.parentTaskId, assigneeId: data.assigneeId === undefined ? current.assigneeId : data.assigneeId });
        if (invalid) return { kind: "validation", error: invalid } as const;
        const updated = await tx.task.updateMany({ where: { id, orgId, version: clientVersion }, data: { ...data, version: { increment: 1 } } });
        if (!updated.count) return { kind: "conflict", currentTask: await tx.task.findFirst({ where: { orgId, id }, select: taskSelect }) } as const;
        const task = await tx.task.findFirstOrThrow({ where: { orgId, id }, select: taskSelect });
        await tx.activityEntry.create({ data: { orgId, taskId: id, actorId, type: "TASK_UPDATED", changes, fromVersion: clientVersion, toVersion: clientVersion + 1 } });
        return { kind: "success", task } as const;
      });
      if (result.kind === "success" && result.task !== undefined) await afterTaskCommit(result.task, actorId, "TASK_UPDATED", requestId);
      return result;
    } catch (error) { if (!isWriteConflict(error)) throw error; return { kind: "conflict", currentTask: await taskRepository.get(orgId, id) } as const; }
  },
  activity(orgId: string, taskId: string, args: { page: number; pageSize: number }) { return taskRepository.activity(orgId, taskId, args); },
  delete(orgId: string, id: string) { return taskRepository.delete(orgId, id); },
};

async function afterTaskCommit(task: { id: string; orgId: string; assigneeId: string | null; version: number }, actorId: string, type: string, requestId?: string) {
  if (task.assigneeId && task.assigneeId !== actorId) await enqueueTaskNotification({ taskId: task.id, orgId: task.orgId, userId: task.assigneeId, version: task.version, type }, requestId);
  try { await publishTaskEvent(task.orgId, { type, taskId: task.id, version: task.version }); } catch (error) { console.error("Failed to publish task event", { error: error instanceof Error ? error.message : String(error) }); }
}
