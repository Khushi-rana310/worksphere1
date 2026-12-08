import { prisma } from "../db";
import { insertNotification } from "./notifications";

export async function runReminders(now = new Date()) {
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tasks = await prisma.task.findMany({ where: { dueDate: { gte: now, lte: tomorrow }, status: { not: "DONE" }, assigneeId: { not: null } }, select: { id: true, orgId: true, assigneeId: true, dueDate: true } });
  const day = now.toISOString().slice(0, 10);
  await Promise.all(tasks.map((task) => insertNotification({ taskId: task.id, orgId: task.orgId, userId: task.assigneeId!, version: 0, type: "TASK_REMINDER", dedupeKey: `reminder:${task.id}:${day}`, payload: { taskId: task.id, dueDate: task.dueDate } })));
}
