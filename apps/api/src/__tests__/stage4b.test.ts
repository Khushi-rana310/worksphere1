import { createHash, randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app";

const prisma = new PrismaClient();
const app = createApp();
const password = process.env.SEED_PASSWORD;
if (!password) throw new Error("SEED_PASSWORD must be set for API integration tests");
const ids = { projects: [] as string[], tasks: [] as string[], teams: [] as string[], invitations: [] as string[], users: [] as string[] };
let orgA = ""; let orgB = ""; let memberA = ""; let memberB = "";

async function token(email: string, orgId: string) { const login = await request(app).post("/api/v1/auth/login").send({ email, password, orgId }); expect(login.status).toBe(200); return login.body.accessToken as string; }
async function project(auth: string, name: string) { const response = await request(app).post("/api/v1/projects").set("Authorization", `Bearer ${auth}`).send({ name }); expect(response.status).toBe(201); ids.projects.push(response.body.data.id); return response.body.data.id as string; }
async function task(auth: string, projectId: string, extra: Record<string, unknown> = {}) { const response = await request(app).post("/api/v1/tasks").set("Authorization", `Bearer ${auth}`).send({ projectId, title: `Task ${Date.now()}`, ...extra }); expect(response.status).toBe(201); ids.tasks.push(response.body.data.id); return response.body.data.id as string; }

beforeAll(async () => {
  const [a, b, ma, mb] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: "owner.org1@example.test" }, include: { memberships: true } }),
    prisma.user.findUniqueOrThrow({ where: { email: "owner.org2@example.test" }, include: { memberships: true } }),
    prisma.user.findUniqueOrThrow({ where: { email: "member.org1@example.test" } }),
    prisma.user.findUniqueOrThrow({ where: { email: "member.org2@example.test" } }),
  ]);
  orgA = a.memberships[0].orgId; orgB = b.memberships[0].orgId; memberA = ma.id; memberB = mb.id;
});
afterEach(async () => {
  if (ids.tasks.length) await prisma.task.deleteMany({ where: { id: { in: ids.tasks } } });
  if (ids.projects.length) { await prisma.auditEvent.deleteMany({ where: { entityId: { in: ids.projects } } }); await prisma.project.deleteMany({ where: { id: { in: ids.projects } } }); }
  if (ids.teams.length) await prisma.team.deleteMany({ where: { id: { in: ids.teams } } });
  if (ids.invitations.length) await prisma.invitation.deleteMany({ where: { id: { in: ids.invitations } } });
  if (ids.users.length) { await prisma.membership.deleteMany({ where: { userId: { in: ids.users } } }); await prisma.user.deleteMany({ where: { id: { in: ids.users } } }); }
  ids.projects.length = 0; ids.tasks.length = 0; ids.teams.length = 0; ids.invitations.length = 0; ids.users.length = 0;
});

describe("tasks, comments, teams, invitations, organizations, and audit events", () => {
  it("creates tasks and records activity in the same transaction", async () => {
    const auth = await token("owner.org1@example.test", orgA); const projectId = await project(auth, "Task project"); const taskId = await task(auth, projectId, { assigneeId: memberA });
    expect((await request(app).get(`/api/v1/tasks/${taskId}`).set("Authorization", `Bearer ${auth}`)).status).toBe(200);
    expect((await request(app).get(`/api/v1/tasks?projectId=${projectId}`).set("Authorization", `Bearer ${auth}`)).status).toBe(200);
    expect((await request(app).patch(`/api/v1/tasks/${taskId}`).set("Authorization", `Bearer ${auth}`).send({ title: "Updated", version: 1 })).status).toBe(200);
    const activities = await prisma.activityEntry.findMany({ where: { taskId } }); expect(activities).toHaveLength(2);
  });

  it("rejects foreign assignees, cross-project parents, invalid input, and unauthorized writes", async () => {
    const owner = await token("owner.org1@example.test", orgA); const member = await token("member.org1@example.test", orgA); const p1 = await project(owner, "Parent project"); const p2 = await project(owner, "Other project"); const parent = await task(owner, p1);
    expect(await request(app).post("/api/v1/tasks").set("Authorization", `Bearer ${owner}`).send({ projectId: p1, title: "foreign", assigneeId: memberB })).toMatchObject({ status: 400 });
    expect((await request(app).post("/api/v1/tasks").set("Authorization", `Bearer ${owner}`).send({ projectId: p2, parentTaskId: parent, title: "cross project" })).status).toBe(400);
    expect((await request(app).post("/api/v1/tasks").set("Authorization", `Bearer ${member}`).send({ projectId: p1, title: "no" })).status).toBe(403);
    expect((await request(app).post("/api/v1/tasks").set("Authorization", `Bearer ${owner}`).send({ projectId: "bad", title: "invalid" })).status).toBe(400);
  });

  it("keeps task and comment list/get endpoints tenant isolated and permits assigned member updates/comments", async () => {
    const ownerA = await token("owner.org1@example.test", orgA); const ownerB = await token("owner.org2@example.test", orgB); const pA = await project(ownerA, "A"); const pB = await project(ownerB, "B"); const tA = await task(ownerA, pA, { assigneeId: memberA }); const tB = await task(ownerB, pB);
    const member = await token("member.org1@example.test", orgA); expect((await request(app).patch(`/api/v1/tasks/${tA}`).set("Authorization", `Bearer ${member}`).send({ title: "member update", version: 1 })).status).toBe(200);
    expect((await request(app).get(`/api/v1/tasks/${tB}`).set("Authorization", `Bearer ${member}`)).status).toBe(404); expect((await request(app).get(`/api/v1/tasks?projectId=${pB}`).set("Authorization", `Bearer ${member}`)).body.data).toHaveLength(0);
    const comment = await request(app).post(`/api/v1/tasks/${tA}/comments`).set("Authorization", `Bearer ${member}`).send({ body: "A comment" }); expect(comment.status).toBe(201); const commentId = comment.body.data.id;
    expect((await request(app).get(`/api/v1/tasks/${tA}/comments`).set("Authorization", `Bearer ${member}`)).status).toBe(200); expect((await request(app).get(`/api/v1/tasks/${tB}/comments`).set("Authorization", `Bearer ${member}`)).status).toBe(404); expect((await request(app).get(`/api/v1/tasks/${tA}/comments/${commentId}`).set("Authorization", `Bearer ${member}`)).status).toBe(200);
  });

  it("keeps teams, audit events, and organization self-view tenant scoped", async () => {
    const a = await token("owner.org1@example.test", orgA); const b = await token("owner.org2@example.test", orgB); const created = await request(app).post("/api/v1/teams").set("Authorization", `Bearer ${a}`).send({ name: "A team", memberIds: [memberA] }); expect(created.status).toBe(201); const id = created.body.data.id; ids.teams.push(id);
    expect((await request(app).get(`/api/v1/teams/${id}`).set("Authorization", `Bearer ${b}`)).status).toBe(404); expect((await request(app).get("/api/v1/teams").set("Authorization", `Bearer ${b}`)).body.data).toHaveLength(0); expect((await request(app).get("/api/v1/organizations/me").set("Authorization", `Bearer ${a}`)).body.data.id).toBe(orgA); expect((await request(app).get("/api/v1/audit-events").set("Authorization", `Bearer ${b}`)).body.data).toHaveLength(0);
  });

  it("accepts an invitation once, never returns its stored hash, and rejects expiry/reuse", async () => {
    const owner = await token("owner.org1@example.test", orgA); const email = `invite-${Date.now()}@example.test`; const created = await request(app).post("/api/v1/invitations").set("Authorization", `Bearer ${owner}`).send({ email, role: "MEMBER", expiresAt: "2030-01-01T00:00:00.000Z" }); expect(created.status).toBe(201); ids.invitations.push(created.body.data.id); expect(created.body).not.toHaveProperty("tokenHash"); const inviteToken = new URL(created.body.inviteLink).searchParams.get("token")!;
    const accepted = await request(app).post("/api/v1/invitations/accept").send({ token: inviteToken, password }); expect(accepted.status).toBe(201); ids.users.push(accepted.body.data.user.id); expect((await request(app).post("/api/v1/invitations/accept").send({ token: inviteToken, password })).status).toBe(400);
    const expiredToken = randomBytes(16).toString("hex"); const expired = await prisma.invitation.create({ data: { orgId: orgA, email: `expired-${Date.now()}@example.test`, role: "MEMBER", tokenHash: createHash("sha256").update(expiredToken).digest("hex"), expiresAt: new Date("2020-01-01") } }); ids.invitations.push(expired.id); expect((await request(app).post("/api/v1/invitations/accept").send({ token: expiredToken, password })).status).toBe(400);
  });
});
afterAll(async () => prisma.$disconnect());
