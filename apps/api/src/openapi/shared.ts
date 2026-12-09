import { z } from "zod";
import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";

export const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
    details: z.unknown().optional(),
  }),
}).meta({ id: "ErrorResponse" });

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1).meta({ description: "Page number", example: 1 }),
  pageSize: z.coerce.number().int().min(1).max(100).default(20).meta({ description: "Items per page (maximum 100)", example: 20 }),
}).meta({ id: "PaginationParameters" });

export const paginatedResponse = z.object({
  data: z.array(z.unknown()),
  pagination: z.object({ page: z.number(), pageSize: z.number(), total: z.number(), totalPages: z.number() }),
}).meta({ id: "PaginatedResponse" });

export const idParam = (name = "id") => z.object({ [name]: z.string().uuid() });
export const emptyResponse = z.object({}).meta({ id: "EmptyResponse" });
export const dataResponse = z.object({ data: z.unknown() });

export function registerOperation(registry: OpenAPIRegistry, config: {
  method: "get" | "post" | "patch" | "delete";
  path: string;
  tag: string;
  summary: string;
  request?: { params?: z.ZodType; query?: z.ZodType; body?: z.ZodType };
  success?: number;
  successSchema?: z.ZodType;
  errors?: number[];
  security?: boolean;
  requestBodyExample?: unknown;
  responseExamples?: Record<number, unknown>;
}) {
  const errors = config.errors ?? [400, 401, 403, 404];
  const responses: Record<number, unknown> = {};
  responses[config.success ?? 200] = {
    description: "Successful response",
    content: { "application/json": { schema: config.successSchema ?? dataResponse } },
  };
  for (const code of errors) responses[code] = { description: errorDescription(code), content: { "application/json": { schema: errorSchema, ...(config.responseExamples?.[code] ? { example: config.responseExamples[code] } : {}) } } };
  registry.registerPath({
    method: config.method,
    path: config.path,
    tags: [config.tag],
    summary: config.summary,
    security: config.security === false ? [] : [{ bearerAuth: [] }],
    request: config.request ? {
      params: config.request.params,
      query: config.request.query,
      body: config.request.body ? { content: { "application/json": { schema: config.request.body, ...(config.requestBodyExample ? { example: config.requestBodyExample } : {}) } } } : undefined,
    } : undefined,
    responses,
  } as never);
}

function errorDescription(code: number): string {
  return ({ 400: "Validation error with field errors", 401: "Unauthorized", 403: "Forbidden", 404: "Resource not found", 409: "Conflict", 429: "Rate limit exceeded", 500: "Internal server error", 502: "Analytics service rejected the request", 503: "Analytics service unavailable" } as Record<number, string>)[code] ?? "Request failed";
}
