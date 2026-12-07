import { z } from "zod";

const status = z.string().trim().min(1).max(50);
export const projectIdSchema = z.object({ id: z.string().uuid() });
export const projectListSchema = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20), status: status.optional() });
export const projectCreateSchema = z.object({ name: z.string().trim().min(1).max(255), description: z.string().max(5000).nullable().optional(), status: status.optional() });
export const projectUpdateSchema = projectCreateSchema.partial().refine((value) => Object.keys(value).length > 0, "At least one field is required");
