import { PrismaClient } from "@prisma/client";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { authenticate, requireRole } from "../auth/middleware";
import { getJwtSecret } from "../config";
import { createAccessToken } from "../auth/tokens";

const prisma = new PrismaClient();
const app = createApp({
  beforeNotFound: (testApp) => {
    testApp.get("/test/role-resource", authenticate, requireRole("OWNER"), (_req, res) => res.json({ ok: true }));
    testApp.get("/test/tenant-resource/:orgId", authenticate, (req, res) => {
      if (req.params.orgId !== req.auth?.orgId) return res.status(404).send();
      return res.json({ ok: true });
    });
  },
});
const password = process.env.SEED_PASSWORD ?? "change_me_locally";

async function seededUser(email: string) {
  return prisma.user.findUnique({ where: { email }, include: { memberships: true } });
}

describe("authentication and authorization", () => {
  let member!: NonNullable<Awaited<ReturnType<typeof seededUser>>>;
  let otherMember!: NonNullable<Awaited<ReturnType<typeof seededUser>>>;
  let admin!: NonNullable<Awaited<ReturnType<typeof seededUser>>>;

  beforeAll(async () => {
    member = (await seededUser("member.org1@example.test"))!;
    otherMember = (await seededUser("member.org2@example.test"))!;
    admin = (await seededUser("platform-admin@example.test"))!;
  });

  it("allows a platform admin to log in without an organization", async () => {
    const response = await request(app).post("/api/v1/auth/login").send({ email: admin.email, password });
    expect(response.status).toBe(200);
    const me = await request(app).get("/api/v1/me").set("Authorization", `Bearer ${response.body.accessToken}`);
    expect(me.body.orgId).toBeNull();
    expect(me.body.role).toBeNull();
  });

  it("logs in successfully and returns a protected user context", async () => {
    const response = await request(app).post("/api/v1/auth/login").send({ email: member.email, password, orgId: member.memberships[0].orgId });
    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe(member.email);
    expect(response.body.accessToken).toEqual(expect.any(String));
    const me = await request(app).get("/api/v1/me").set("Authorization", `Bearer ${response.body.accessToken}`);
    expect(me.body.orgId).toBe(member.memberships[0].orgId);
  });

  it.each([
    ["wrong password", { email: "member.org1@example.test", password: "wrong" }],
    ["unknown email", { email: "unknown@example.test", password }],
  ])("returns the same response for %s", async (_label, body) => {
    const response = await request(app).post("/api/v1/auth/login").send(body);
    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe("Invalid email, password, or organization");
  });

  it("returns the same response when the user is not a member of the organization", async () => {
    const response = await request(app).post("/api/v1/auth/login").send({ email: member.email, password, orgId: otherMember.memberships[0].orgId });
    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe("Invalid email, password, or organization");
  });

  it("rejects invalid and expired access tokens", async () => {
    expect((await request(app).get("/api/v1/me").set("Authorization", "Bearer invalid")).status).toBe(401);
    const expired = jwt.sign({ userId: member.id, orgId: member.memberships[0].orgId, role: member.memberships[0].role, isPlatformAdmin: false }, getJwtSecret(), { expiresIn: "-1s" });
    expect((await request(app).get("/api/v1/me").set("Authorization", `Bearer ${expired}`)).status).toBe(401);
  });

  it("rotates refresh tokens and detects reuse", async () => {
    const login = await request(app).post("/api/v1/auth/login").send({ email: member.email, password, orgId: member.memberships[0].orgId });
    const oldCookie = login.headers["set-cookie"][0];
    const refreshed = await request(app).post("/api/v1/auth/refresh").set("Cookie", oldCookie);
    expect(refreshed.status).toBe(200);
    expect(refreshed.headers["set-cookie"][0]).not.toBe(oldCookie);
    const reused = await request(app).post("/api/v1/auth/refresh").set("Cookie", oldCookie);
    expect(reused.status).toBe(401);
    const family = await prisma.refreshToken.findFirst({ where: { userId: member.id }, orderBy: { createdAt: "desc" } });
    expect(family?.revokedAt).not.toBeNull();
  });

  it("revokes refresh tokens on logout", async () => {
    const login = await request(app).post("/api/v1/auth/login").send({ email: member.email, password, orgId: member.memberships[0].orgId });
    const cookie = login.headers["set-cookie"][0];
    expect((await request(app).post("/api/v1/auth/logout").set("Cookie", cookie)).status).toBe(204);
    expect((await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie)).status).toBe(401);
  });

  it("returns 403 for a role that is not allowed and enforces tenant boundaries", async () => {
    const response = await request(app).post("/api/v1/auth/login").send({ email: member.email, password, orgId: member.memberships[0].orgId });
    const token = response.body.accessToken as string;
    expect((await request(app).get("/test/role-resource").set("Authorization", `Bearer ${token}`)).status).toBe(403);
    expect((await request(app).get(`/test/tenant-resource/${otherMember.memberships[0].orgId}`).set("Authorization", `Bearer ${token}`)).status).toBe(404);
  });
});

afterAll(async () => prisma.$disconnect());
