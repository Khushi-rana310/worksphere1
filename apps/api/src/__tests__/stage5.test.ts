import { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app";

const prisma = new PrismaClient();
const app = createApp();
const password = process.env.SEED_PASSWORD;
if (!password) throw new Error("SEED_PASSWORD must be set for API integration tests");
const createdTasks: string[] = [];
const createdProjects: string[] = [];
let orgA = "";
let orgB = "";

async function login(email: string, orgId: string) {
  const response = await request(app).post("/api/v1/auth/login").send({ email, password, orgId });
  expect(response.status).toBe(200);
  return response.body.accessToken as string;
}

async function makeTask(token: string) {
  const project = await request(app).post("/api/v1/projects").set("Authorization", `Bearer ${token}`).send({ name: `Stage 5 ${Date.now()}` });
  expect(project.status).toBe(201);
  createdProjects.push(project.body.data.id);
  const task = await request(app).post("/api/v1/tasks").set("Authorization", `Bearer ${token}`).send({ projectId: project.body.data.id, title: "Original" });
  expect(task.status).toBe(201);
  createdTasks.push(task.body.data.id);
  return task.body.data as { id: string; version: number };
}

beforeAll(async () => {
  const [a, b] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "owner.org1@example.test" }, include: { memberships: true } }),
    prisma.user.findUniqueOrThrow({ where: { email: "owner.org2@example.test" }, include: { memberships: true } }),
  ]);
  orgA = a.memberships[0].orgId;
  orgB = b.memberships[0].orgId;
});

afterEach(async () => {
  if (createdTasks.length) await prisma.task.deleteMany({ where: { id: { in: createdTasks } } });
  if (createdProjects.length) { await prisma.auditEvent.deleteMany({ where: { entityId: { in: createdProjects } } }); await prisma.project.deleteMany({ where: { id: { in: createdProjects } } }); }
  createdTasks.length = 0;
  createdProjects.length = 0;
});

describe("task optimistic locking", () => {
  it("does not silently overwrite a concurrent update (lost update)", async () => {
    const token = await login("owner.org1@example.test", orgA);
    const task = await makeTask(token);
    const responses = await Promise.all(["First", "Second"].map((title) => request(app).patch(`/api/v1/tasks/${task.id}`).set("Authorization", `Bearer ${token}`).send({ title, version: task.version })));
    expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
    expect(responses.filter((response) => response.status === 409)).toHaveLength(1);
    expect((await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).version).toBe(task.version + 1);
    expect(await prisma.activityEntry.count({ where: { taskId: task.id, type: "TASK_UPDATED" } })).toBe(1);
  });

  it("allows one winner among ten simultaneous updates and returns the newer task for stale writes", async () => {
    const token = await login("owner.org1@example.test", orgA);
    const task = await makeTask(token);
    const responses = await Promise.all(Array.from({ length: 10 }, (_, index) => request(app).patch(`/api/v1/tasks/${task.id}`).set("Authorization", `Bearer ${token}`).send({ title: `Update ${index}`, version: task.version })));
    expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
    expect(responses.filter((response) => response.status === 409)).toHaveLength(9);
    const stale = await request(app).patch(`/api/v1/tasks/${task.id}`).set("Authorization", `Bearer ${token}`).send({ title: "Stale", version: task.version });
    expect(stale.status).toBe(409);
    expect(stale.body.error.details.currentTask.version).toBe(task.version + 1);
  });

  it("rejects missing versions, records no activity for no-ops, and exposes field changes", async () => {
    const token = await login("owner.org1@example.test", orgA);
    const task = await makeTask(token);
    expect((await request(app).patch(`/api/v1/tasks/${task.id}`).set("Authorization", `Bearer ${token}`).send({ title: "Original" })).status).toBe(400);
    const noOp = await request(app).patch(`/api/v1/tasks/${task.id}`).set("Authorization", `Bearer ${token}`).send({ title: "Original", version: task.version });
    expect(noOp.status).toBe(200);
    expect(noOp.body.data.version).toBe(task.version);
    expect(await prisma.activityEntry.count({ where: { taskId: task.id, type: "TASK_UPDATED" } })).toBe(0);
    const update = await request(app).patch(`/api/v1/tasks/${task.id}`).set("Authorization", `Bearer ${token}`).send({ title: "Changed", version: task.version });
    expect(update.status).toBe(200);
    const activity = await request(app).get(`/api/v1/tasks/${task.id}/activity`).set("Authorization", `Bearer ${token}`);
    expect(activity.status).toBe(200);
    expect(activity.body.data[0].changes).toEqual({ title: { from: "Original", to: "Changed" } });
  });

  it("keeps PATCH and activity tenant scoped", async () => {
    const ownerA = await login("owner.org1@example.test", orgA);
    const ownerB = await login("owner.org2@example.test", orgB);
    const task = await makeTask(ownerA);
    expect((await request(app).patch(`/api/v1/tasks/${task.id}`).set("Authorization", `Bearer ${ownerB}`).send({ title: "Foreign", version: task.version })).status).toBe(404);
    expect((await request(app).get(`/api/v1/tasks/${task.id}/activity`).set("Authorization", `Bearer ${ownerB}`)).status).toBe(404);
  });
});

afterAll(async () => prisma.$disconnect());
