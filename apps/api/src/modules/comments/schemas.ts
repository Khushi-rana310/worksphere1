import { z } from "zod";
export const commentParamsSchema = z.object({ taskId: z.string().uuid(), id: z.string().uuid().optional() });
export const commentCreateSchema = z.object({ body: z.string().trim().min(1).max(10000) });
export const commentUpdateSchema = commentCreateSchema.partial().refine((v) => Object.keys(v).length > 0, "At least one field is required");
export const commentListSchema = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });
