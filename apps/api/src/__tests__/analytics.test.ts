import { createServer, type Server } from "node:http";
import { PrismaClient, TaskStatus } from "@prisma/client";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app";

const prisma = new PrismaClient();
const app = createApp();
const password = process.env.SEED_PASSWORD;
if (!password) throw new Error("SEED_PASSWORD must be set for API integration tests");
const apiKey = "test-analytics-api-key-with-at-least-32-chars";
process.env.ANALYTICS_API_KEY = apiKey;

let analyticsServer: Server;
let analyticsPort = 0;
let mode: "success" | "timeout" | "always-5xx" | "first-5xx" | "4xx" = "success";
let calls = 0;
const pathCalls = new Map<string, number>();
const received: { path: string; headers: Record<string, string | string[] | undefined>; body: Record<string, unknown> }[] = [];
const createdProjects: string[] = [];
const createdTasks: string[] = [];
let orgA = "";
let orgB = "";

function startAnalyticsServiceTestDouble(): Promise<void> {
  return new Promise((resolve) => {
    analyticsServer = createServer((req, res) => {
      calls += 1;
      if (mode === "timeout") return;
      const path = req.url ?? "";
      pathCalls.set(path, (pathCalls.get(path) ?? 0) + 1);
      let raw = "";
      req.on("data", (chunk) => { raw += chunk; });
      req.on("end", () => {
        received.push({ path: req.url ?? "", headers: req.headers, body: JSON.parse(raw) });
        if (mode === "4xx") { res.writeHead(400, { "content-type": "application/json" }); res.end("{}"); return; }
        if (mode === "always-5xx" || (mode === "first-5xx" && pathCalls.get(path) === 1)) { res.writeHead(500); res.end("failure"); return; }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(req.url?.endsWith("project-health") ? JSON.stringify({ completion_rate: 1, overdue_count: 0, average_cycle_time_hours: 2, risk_level: "LOW" }) : JSON.stringify({ assignees: {} }));
      });
    }).listen(0, "127.0.0.1", () => {
      analyticsPort = (analyticsServer.address() as { port: number }).port;
      process.env.ANALYTICS_URL = `http://127.0.0.1:${analyticsPort}`;
      resolve();
    });
  });
}

async function login(email: string, orgId: string): Promise<string> {
  const response = await request(app).post("/api/v1/auth/login").send({ email, password, orgId });
  expect(response.status).toBe(200);
  return response.body.accessToken as string;
}

async function makeProject(token: string, name: string): Promise<string> {
  const response = await request(app).post("/api/v1/projects").set("Authorization", `Bearer ${token}`).send({ name });
  expect(response.status).toBe(201);
  createdProjects.push(response.body.data.id);
  return response.body.data.id as string;
}

async function makeDatabaseProject(orgId: string, name: string): Promise<string> {
  const project = await prisma.project.create({ data: { orgId, name } });
  createdProjects.push(project.id);
  return project.id;
}

beforeAll(async () => {
  const [a, b] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "owner.org1@example.test" }, include: { memberships: true } }),
    prisma.user.findUniqueOrThrow({ where: { email: "owner.org2@example.test" }, include: { memberships: true } }),
  ]);
  orgA = a.memberships[0].orgId;
  orgB = b.memberships[0].orgId;
  const existingOrgBProjects = await prisma.project.findMany({ where: { orgId: orgB }, select: { id: true } });
  // Remove only stale audit rows for projects already deleted by an interrupted test run.
  await prisma.auditEvent.deleteMany({ where: { orgId: orgB, entityType: "PROJECT", entityId: { notIn: existingOrgBProjects.map((project) => project.id) } } });
  await startAnalyticsServiceTestDouble();
});

afterEach(async () => {
  if (createdTasks.length) await prisma.task.deleteMany({ where: { id: { in: createdTasks } } });
  if (createdProjects.length) {
    await prisma.auditEvent.deleteMany({ where: { entityId: { in: createdProjects } } });
    await prisma.project.deleteMany({ where: { id: { in: createdProjects } } });
  }
  createdTasks.length = 0;
  createdProjects.length = 0;
  mode = "success";
  calls = 0;
  pathCalls.clear();
  received.length = 0;
});

describe("project analytics integration", () => {
  it("sends only the caller org's allowed task fields and API key", async () => {
    const ownerA = await login("owner.org1@example.test", orgA);
    const projectA = await makeProject(ownerA, "Analytics A");
    const projectB = await makeDatabaseProject(orgB, "Analytics B");
    const [taskA, taskB] = await Promise.all([
      prisma.task.create({ data: { orgId: orgA, projectId: projectA, title: "secret A", description: "private A" } }),
      prisma.task.create({ data: { orgId: orgB, projectId: projectB, title: "secret B", description: "private B" } }),
    ]);
    createdTasks.push(taskA.id, taskB.id);
    const response = await request(app).get(`/api/v1/projects/${projectA}/analytics`).set("Authorization", `Bearer ${ownerA}`);
    expect(response.status).toBe(200);
    expect(received).toHaveLength(2);
    for (const call of received) {
      expect(call.headers["x-api-key"]).toBe(apiKey);
      expect((call.body.tasks as Record<string, unknown>[]).map((task) => task.taskId)).toEqual([taskA.id]);
      expect(Object.keys((call.body.tasks as Record<string, unknown>[])[0])).toEqual(["taskId", "assigneeId", "status", "createdAt", "completedAt", "dueDate"]);
      expect(JSON.stringify(call.body)).not.toContain("secret");
    }
  });

  it("retries one 5xx and succeeds, but does not retry a 4xx", async () => {
    const owner = await login("owner.org1@example.test", orgA);
    const project = await makeProject(owner, "Retry analytics");
    mode = "first-5xx";
    expect((await request(app).get(`/api/v1/projects/${project}/analytics`).set("Authorization", `Bearer ${owner}`)).status).toBe(200);
    expect(calls).toBe(4);
    calls = 0; received.length = 0; mode = "4xx";
    expect((await request(app).get(`/api/v1/projects/${project}/analytics`).set("Authorization", `Bearer ${owner}`)).status).toBe(502);
    expect(calls).toBe(2);
  });

  it("returns 503 after timeout or two 5xx responses", async () => {
    const owner = await login("owner.org1@example.test", orgA);
    const project = await makeProject(owner, "Failure analytics");
    mode = "timeout";
    expect((await request(app).get(`/api/v1/projects/${project}/analytics`).set("Authorization", `Bearer ${owner}`)).status).toBe(503);
    calls = 0; mode = "always-5xx";
    const response = await request(app).get(`/api/v1/projects/${project}/analytics`).set("Authorization", `Bearer ${owner}`);
    expect(response.status).toBe(503);
    expect(response.body.error.message).toBe("Analytics service is unavailable");
  }, 15000);

  it("enforces role and tenant boundaries", async () => {
    const ownerA = await login("owner.org1@example.test", orgA);
    const memberA = await login("member.org1@example.test", orgA);
    const projectB = await makeDatabaseProject(orgB, "Foreign analytics");
    const projectA = await makeProject(ownerA, "Member analytics");
    expect((await request(app).get(`/api/v1/projects/${projectA}/analytics`).set("Authorization", `Bearer ${memberA}`)).status).toBe(403);
    expect((await request(app).get(`/api/v1/projects/${projectB}/analytics`).set("Authorization", `Bearer ${ownerA}`)).status).toBe(404);
  });

  it("marks results truncated after selecting the newest 5000 tasks", async () => {
    const owner = await login("owner.org1@example.test", orgA);
    const project = await makeProject(owner, "Bulk analytics");
    const rows = Array.from({ length: 5001 }, (_, index) => ({ orgId: orgA, projectId: project, title: `bulk-${index}`, status: TaskStatus.TODO }));
    await prisma.task.createMany({ data: rows });
    const tasks = await prisma.task.findMany({ where: { projectId: project }, select: { id: true } });
    createdTasks.push(...tasks.map((task) => task.id));
    const response = await request(app).get(`/api/v1/projects/${project}/analytics`).set("Authorization", `Bearer ${owner}`);
    expect(response.status).toBe(200);
    expect(response.body.data.truncated).toBe(true);
    expect((received[0].body.tasks as unknown[]).length).toBe(5000);
  }, 30000);
});

afterAll(async () => {
  await new Promise<void>((resolve) => analyticsServer.close(() => resolve()));
  await prisma.$disconnect();
});

