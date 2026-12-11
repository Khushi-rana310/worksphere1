import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { closeQueueConnection, enqueueTaskNotification, notificationJobId, notificationQueue, type NotificationJob } from "./notifications";

describe("task notification queueing", () => {
  afterAll(async () => closeQueueConnection());

  it("enqueues a deterministic colon-free job once for duplicate events", async () => {
    const event: NotificationJob = {
      taskId: `queue-regression-${randomUUID()}`,
      orgId: randomUUID(),
      userId: randomUUID(),
      version: 1,
      type: "TASK_UPDATED",
    };
    const jobId = notificationJobId(event);
    expect(jobId).not.toContain(":");

    try {
      await enqueueTaskNotification(event);
      const enqueuedJob = await notificationQueue.getJob(jobId);
      expect(enqueuedJob).not.toBeNull();

      await enqueueTaskNotification(event);
      const matchingJobs = (await notificationQueue.getJobs(["waiting", "delayed", "active", "completed", "failed"]))
        .filter((job) => job.id === jobId);
      expect(matchingJobs).toHaveLength(1);
    } finally {
      const job = await notificationQueue.getJob(jobId);
      if (job) await job.remove();
    }
  });
});
