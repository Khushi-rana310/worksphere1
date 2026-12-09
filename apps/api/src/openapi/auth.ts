import { z } from "zod";
import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { registerOperation, errorSchema } from "./shared";

const login = z.object({ email: z.string().email().meta({ example: "alex@example.com" }), password: z.string().min(1).meta({ example: "fake-password-for-docs" }), orgId: z.string().uuid().nullable().optional() });
const authSuccess = z.object({ accessToken: z.string().meta({ example: "fake-access-token" }), user: z.object({ id: z.string(), email: z.string(), isPlatformAdmin: z.boolean() }) });

export function registerAuth(registry: OpenAPIRegistry) {
  registerOperation(registry, { method: "post", path: "/api/v1/auth/login", tag: "auth", summary: "Log in", request: { body: login }, requestBodyExample: { email: "alex@example.com", password: "fake-password-for-docs", orgId: null }, successSchema: authSuccess, errors: [400, 401, 429], security: false });
  registerOperation(registry, { method: "post", path: "/api/v1/auth/refresh", tag: "auth", summary: "Refresh the access token", successSchema: z.object({ accessToken: z.string().meta({ example: "fake-access-token" }) }), errors: [401], security: false });
  registerOperation(registry, { method: "post", path: "/api/v1/auth/logout", tag: "auth", summary: "Log out", success: 204, successSchema: z.object({}), errors: [500], security: false });
}
