import { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app";

const prisma = new PrismaClient();
const app = createApp();
const password = process.env.SEED_PASSWORD;
if (!password) throw new Error("SEED_PASSWORD must be set for API integration tests");

async function auth(email: string, orgId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const response = await request(app).post("/api/v1/auth/login").send({ email: user.email, password, orgId });
  expect(response.status).toBe(200);
  return response.body.accessToken as string;
}

describe("projects and milestones", () => {
  let orgA!: string;
  let orgB!: string;
  let ownerA!: string;
  let memberA!: string;
  let ownerB!: string;
  const projectIds: string[] = [];

  beforeAll(async () => {
    const [owner, member, otherOwner] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { email: "owner.org1@example.test" }, include: { memberships: true } }),
      prisma.user.findUniqueOrThrow({ where: { email: "member.org1@example.test" }, include: { memberships: true } }),
      prisma.user.findUniqueOrThrow({ where: { email: "owner.org2@example.test" }, include: { memberships: true } }),
    ]);
    ownerA = owner.id; memberA = member.id; ownerB = otherOwner.id;
    orgA = owner.memberships[0].orgId; orgB = otherOwner.memberships[0].orgId;
  });

  afterEach(async () => {
    if (projectIds.length) {
      await prisma.auditEvent.deleteMany({ where: { entityId: { in: projectIds } } });
      await prisma.project.deleteMany({ where: { id: { in: projectIds } } });
      projectIds.length = 0;
    }
  });

  it("supports project and nested milestone CRUD and audits project writes", async () => {
    const token = await auth("owner.org1@example.test", orgA);
    const created = await request(app).post("/api/v1/projects").set("Authorization", `Bearer ${token}`).send({ name: "Stage 4a project", status: "PLANNED" });
    expect(created.status).toBe(201);
    const projectId = created.body.data.id as string; projectIds.push(projectId);
    expect((await request(app).get("/api/v1/projects?page=1&pageSize=10&status=PLANNED").set("Authorization", `Bearer ${token}`)).status).toBe(200);
    expect((await request(app).get(`/api/v1/projects/${projectId}`).set("Authorization", `Bearer ${token}`)).status).toBe(200);
    const milestone = await request(app).post(`/api/v1/projects/${projectId}/milestones`).set("Authorization", `Bearer ${token}`).send({ name: "First milestone", dueDate: "2030-01-01T00:00:00.000Z" });
    expect(milestone.status).toBe(201);
    const milestoneId = milestone.body.data.id as string;
    expect((await request(app).get(`/api/v1/projects/${projectId}/milestones?page=1&pageSize=10`).set("Authorization", `Bearer ${token}`)).status).toBe(200);
    expect((await request(app).patch(`/api/v1/projects/${projectId}/milestones/${milestoneId}`).set("Authorization", `Bearer ${token}`).send({ status: "DONE" })).status).toBe(200);
    expect((await request(app).delete(`/api/v1/projects/${projectId}/milestones/${milestoneId}`).set("Authorization", `Bearer ${token}`)).status).toBe(204);
    expect((await request(app).patch(`/api/v1/projects/${projectId}`).set("Authorization", `Bearer ${token}`).send({ status: "ACTIVE" })).status).toBe(200);
    expect((await request(app).delete(`/api/v1/projects/${projectId}`).set("Authorization", `Bearer ${token}`)).status).toBe(204);
    projectIds.pop();
    const audit = await prisma.auditEvent.findMany({ where: { entityId: projectId }, orderBy: { action: "asc" } });
    expect(audit.map((event) => event.action)).toEqual(["CREATE", "DELETE", "UPDATE"]);
  });

  it("returns field-level validation errors and rejects pageSize over 100", async () => {
    const token = await auth("owner.org1@example.test", orgA);
    const invalid = await request(app).post("/api/v1/projects").set("Authorization", `Bearer ${token}`).send({ name: "" });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ field: "name" })]));
    const page = await request(app).get("/api/v1/projects?pageSize=101").set("Authorization", `Bearer ${token}`);
    expect(page.status).toBe(400);
  });

  it("enforces write roles and tenant isolation with 404", async () => {
    const ownerToken = await auth("owner.org2@example.test", orgB);
    const foreign = await request(app).post("/api/v1/projects").set("Authorization", `Bearer ${ownerToken}`).send({ name: "Org B only" });
    expect(foreign.status).toBe(201); const projectId = foreign.body.data.id as string; projectIds.push(projectId);
    const memberToken = await auth("member.org1@example.test", orgA);
    expect((await request(app).get(`/api/v1/projects/${projectId}`).set("Authorization", `Bearer ${memberToken}`)).status).toBe(404);
    expect((await request(app).patch(`/api/v1/projects/${projectId}`).set("Authorization", `Bearer ${memberToken}`).send({ name: "no" })).status).toBe(403);
    const ownerAToken = await auth("owner.org1@example.test", orgA);
    expect((await request(app).patch(`/api/v1/projects/${projectId}`).set("Authorization", `Bearer ${ownerAToken}`).send({ name: "no" })).status).toBe(404);
    expect((await request(app).delete(`/api/v1/projects/${projectId}`).set("Authorization", `Bearer ${ownerAToken}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/projects/${projectId}`).set("Authorization", `Bearer ${ownerToken}`)).status).toBe(200);
  });

  it("keeps orgId out of the request body and query", async () => {
    const token = await auth("owner.org1@example.test", orgA);
    const response = await request(app).post("/api/v1/projects").set("Authorization", `Bearer ${token}`).send({ name: "Token scoped", orgId: orgB });
    expect(response.status).toBe(201); projectIds.push(response.body.data.id);
    expect(response.body.data.orgId).toBe(orgA);
  });
});

afterAll(async () => prisma.$disconnect());
