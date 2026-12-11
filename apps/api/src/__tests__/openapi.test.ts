import request from "supertest";
import SwaggerParser from "@apidevtools/swagger-parser";
import { describe, expect, it } from "vitest";
import { createApp } from "../app";
import { buildOpenApiDocument } from "../openapi";

const expectedRoutes = [
  ["post", "/api/v1/auth/login"], ["post", "/api/v1/auth/refresh"], ["post", "/api/v1/auth/logout"], ["get", "/api/v1/me"], ["get", "/api/v1/organizations/me"],
  ["get", "/api/v1/projects"], ["get", "/api/v1/projects/{id}"], ["post", "/api/v1/projects"], ["patch", "/api/v1/projects/{id}"], ["delete", "/api/v1/projects/{id}"],
  ["get", "/api/v1/projects/{projectId}/milestones"], ["get", "/api/v1/projects/{projectId}/milestones/{id}"], ["post", "/api/v1/projects/{projectId}/milestones"], ["patch", "/api/v1/projects/{projectId}/milestones/{id}"], ["delete", "/api/v1/projects/{projectId}/milestones/{id}"],
  ["get", "/api/v1/tasks"], ["get", "/api/v1/tasks/{id}"], ["post", "/api/v1/tasks"], ["patch", "/api/v1/tasks/{id}"], ["delete", "/api/v1/tasks/{id}"], ["get", "/api/v1/tasks/{taskId}/activity"],
  ["get", "/api/v1/tasks/{taskId}/comments"], ["get", "/api/v1/tasks/{taskId}/comments/{id}"], ["post", "/api/v1/tasks/{taskId}/comments"], ["patch", "/api/v1/tasks/{taskId}/comments/{id}"], ["delete", "/api/v1/tasks/{taskId}/comments/{id}"],
  ["get", "/api/v1/teams"], ["get", "/api/v1/teams/{id}"], ["post", "/api/v1/teams"], ["patch", "/api/v1/teams/{id}"], ["delete", "/api/v1/teams/{id}"], ["get", "/api/v1/teams/{id}/members"], ["post", "/api/v1/teams/{id}/members"], ["delete", "/api/v1/teams/{id}/members/{userId}"],
  ["post", "/api/v1/invitations"], ["post", "/api/v1/invitations/accept"], ["get", "/api/v1/audit-events"], ["get", "/api/v1/notifications"], ["patch", "/api/v1/notifications/{id}/read"], ["get", "/api/v1/admin/failed-jobs"], ["post", "/api/v1/admin/failed-jobs/{id}/retry"], ["get", "/api/v1/events"], ["get", "/api/v1/projects/{id}/analytics"], ["post", "/api/v1/webhooks/test-provider"],
] as const;

describe("OpenAPI documentation", () => {
  it("documents every route found by walking the Express router stack", () => {
    const app = createApp();
    const found: string[] = [];
    const walk = (router: { stack?: Array<any> }, prefix = "") => {
      for (const layer of router.stack ?? []) {
        if (layer.route) {
          for (const method of Object.keys(layer.route.methods)) {
            found.push(`${method} ${prefix}${layer.route.path}`.replace(/:([^/]+)/g, "{$1}").replace(/\/$/, ""));
          }
        } else if (layer.handle?.stack) {
          walk(layer.handle, `${prefix}${typeof layer.rawPath === "string" && layer.rawPath !== "/" ? layer.rawPath : ""}`);
        }
      }
    };
    walk((app as any).router);
    const documented = new Set(expectedRoutes.map(([method, path]) => `${method} ${path}`));
    expect(found.filter((route) => !route.includes("/api/docs") && !route.includes("/api/openapi.json") && route !== "get /health").sort()).toEqual([...documented].sort());
  });

  it("generates a valid OpenAPI 3 document with success and error responses", async () => {
    const spec = buildOpenApiDocument();
    await SwaggerParser.validate(spec as never);
    for (const [method, path] of expectedRoutes) {
      const operation = (spec.paths as Record<string, Record<string, { responses?: Record<string, unknown> }>>)[path][method];
      expect(operation, `${method} ${path} is missing from the generated OpenAPI document`).toBeDefined();
      expect(Object.keys(operation.responses ?? {}).some((code) => code.startsWith("2")), `${method} ${path} is missing a success response`).toBe(true);
      expect(Object.keys(operation.responses ?? {}).some((code) => !code.startsWith("2")), `${method} ${path} is missing an error response`).toBe(true);
    }
    const serialized = JSON.stringify(spec);
    expect(serialized).not.toMatch(/[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/);
    expect(serialized).not.toMatch(/"password"\s*:\s*"(?:password|secret|[^"]*secret[^"]*)"/i);
  });

  it("serves public JSON and Swagger UI while retaining strict health CSP", async () => {
    const app = createApp();
    const raw = await request(app).get("/api/openapi.json");
    expect(raw.status).toBe(200);
    expect(raw.headers["content-type"]).toMatch(/json/);
    const docs = await request(app).get("/api/docs");
    expect(docs.status).toBe(301);
    expect(docs.headers.location).toBe("/api/docs/");
    const docsPage = await request(app).get("/api/docs/");
    expect(docsPage.status).toBe(200);
    expect(docsPage.text).toMatch(/swagger/i);
    const health = await request(app).get("/health");
    expect(health.headers["content-security-policy"]).toContain("default-src 'self'");
  });
});
