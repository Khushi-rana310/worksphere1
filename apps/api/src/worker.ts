import { Worker, type Job } from "bullmq";
import { prisma } from "./db";
import { createRedisConnection } from "./jobs/redis";
import { closeQueueConnection, insertNotification, NOTIFICATION_QUEUE, scheduleReminders, type NotificationJob, type ReminderJob } from "./jobs/notifications";
import { runReminders } from "./jobs/reminders";

const connection = createRedisConnection();
const worker = new Worker<NotificationJob | ReminderJob>(NOTIFICATION_QUEUE, async (job: Job<NotificationJob | ReminderJob>) => {
  if (job.name === "reminders") return runReminders();
  await insertNotification(job.data as NotificationJob);
}, { connection, prefix: process.env.QUEUE_PREFIX ?? "worksphere" });

worker.on("failed", async (job, error) => {
  if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) return;
  await prisma.failedJob.upsert({ where: { queue_jobId: { queue: NOTIFICATION_QUEUE, jobId: job.id! } }, create: { orgId: job.data.orgId ?? null, queue: NOTIFICATION_QUEUE, jobId: job.id!, name: job.name, payload: job.data, error: error.message, attempts: job.attemptsMade, failedAt: new Date() }, update: {} });
});

const shutdown = async () => { await worker.close(); await closeQueueConnection(); await connection.quit(); await prisma.$disconnect(); process.exit(0); };
process.on("SIGTERM", shutdown); process.on("SIGINT", shutdown);
void worker.waitUntilReady().then(async () => { await scheduleReminders(); console.log("Notification worker listening"); });
