import type { Prisma } from "@prisma/client";
import { prisma } from "../../db";
import { taskRepository } from "./repositories";
async function validateRelations(orgId: string, data: { projectId: string; milestoneId?: string | null; parentTaskId?: string | null; assigneeId?: string | null }) {
  if (!(await taskRepository.project(orgId, data.projectId))) return "Project not found";
  if (data.milestoneId) { const milestone = await taskRepository.milestone(orgId, data.milestoneId); if (!milestone || milestone.projectId !== data.projectId) return "Milestone must belong to the project"; }
  if (data.parentTaskId) { const parent = await taskRepository.parent(orgId, data.parentTaskId); if (!parent || parent.projectId !== data.projectId) return "Parent task must belong to the project"; }
  if (data.assigneeId && !(await taskRepository.assignee(orgId, data.assigneeId))) return "Assignee must be a member of the organization";
  return null;
}
export const taskService = {
  list(orgId: string, args: Parameters<typeof taskRepository.list>[1]) { return taskRepository.list(orgId, args); },
  get(orgId: string, id: string) { return taskRepository.get(orgId, id); },
  async create(orgId: string, actorId: string, data: Prisma.TaskCreateInput & { projectId: string; milestoneId?: string; parentTaskId?: string | null; assigneeId?: string | null }) { const invalid = await validateRelations(orgId, data); if (invalid) return { error: invalid } as const; return { task: await prisma.$transaction(async (tx) => { const task = await taskRepository.create(tx, orgId, { ...data, orgId } as Prisma.TaskUncheckedCreateInput); await tx.activityEntry.create({ data: { orgId, taskId: task.id, actorId, type: "TASK_CREATED", changes: {}, toVersion: task.version } }); return task; }) } as const; },
  async update(orgId: string, actorId: string, id: string, data: Prisma.TaskUpdateInput & { projectId?: string; milestoneId?: string | null; parentTaskId?: string | null; assigneeId?: string | null }) { const current = await taskRepository.get(orgId, id); if (!current) return null; const relations = { projectId: data.projectId ?? current.projectId, milestoneId: data.milestoneId === undefined ? current.milestoneId : data.milestoneId, parentTaskId: data.parentTaskId === undefined ? current.parentTaskId : data.parentTaskId, assigneeId: data.assigneeId === undefined ? current.assigneeId : data.assigneeId }; const invalid = await validateRelations(orgId, relations); if (invalid) return { error: invalid } as const; const { projectId: _p, milestoneId: _m, parentTaskId: _parent, assigneeId: _a, ...changes } = data; return { task: await prisma.$transaction(async (tx) => { const task = await taskRepository.update(tx, orgId, id, changes); if (!task) return null; await tx.activityEntry.create({ data: { orgId, taskId: id, actorId, type: "TASK_UPDATED", changes: changes as Prisma.InputJsonValue, fromVersion: current.version, toVersion: task.version } }); return task; }) } as const; },
  delete(orgId: string, id: string) { return taskRepository.delete(orgId, id); },
};
