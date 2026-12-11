import { Queue } from "bullmq";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { createRedisConnection } from "./redis";

export const NOTIFICATION_QUEUE = "notifications";
export type NotificationJob = { taskId: string; orgId: string; userId: string; version: number; type: string; dedupeKey?: string; payload?: Prisma.InputJsonValue };
export type ReminderJob = Record<string, never>;
const queueConnection = createRedisConnection();
export const notificationQueue = new Queue<NotificationJob | ReminderJob>(NOTIFICATION_QUEUE, { connection: queueConnection, prefix: process.env.QUEUE_PREFIX ?? "worksphere", defaultJobOptions: { attempts: 5, backoff: { type: "exponential", delay: 1000 }, removeOnComplete: { count: 1000 }, removeOnFail: false } });

export function notificationJobId(data: Pick<NotificationJob, "taskId" | "version" | "userId">): string {
  const identity = Buffer.from(JSON.stringify([data.taskId, data.version, data.userId])).toString("base64url");
  return `notif-${identity}`;
}

export async function enqueueTaskNotification(data: NotificationJob, requestId?: string): Promise<void> {
  try {
    await notificationQueue.add(data.type, data, { jobId: notificationJobId(data) });
  } catch (error) {
    console.error("Failed to enqueue notification", { requestId, error: error instanceof Error ? error.message : String(error) });
  }
}

export async function publishTaskEvent(orgId: string, event: Record<string, unknown>) {
  const publisher = createRedisConnection();
  try { await publisher.publish(`events:org:${orgId}`, JSON.stringify(event)); } finally { await publisher.quit(); }
}

export async function insertNotification(job: NotificationJob) {
  try {
    await prisma.notification.create({ data: { orgId: job.orgId, userId: job.userId, type: job.type, payload: job.payload ?? { taskId: job.taskId, version: job.version }, dedupeKey: job.dedupeKey ?? `task:${job.taskId}:v${job.version}` } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return;
    throw error;
  }
}

export async function closeQueueConnection() { await notificationQueue.close(); await queueConnection.quit(); }

export async function scheduleReminders() {
  await notificationQueue.upsertJobScheduler("reminders-hourly", { every: 60 * 60 * 1000 }, { name: "reminders", data: {}, opts: { removeOnComplete: { count: 100 } } });
}
