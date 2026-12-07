import { z } from "zod";
export const teamIdSchema = z.object({ id: z.string().uuid() });
export const teamCreateSchema = z.object({ name: z.string().trim().min(1).max(255), memberIds: z.array(z.string().uuid()).max(100).default([]) });
export const teamUpdateSchema = teamCreateSchema.pick({ name: true }).partial().refine((v) => Object.keys(v).length > 0, "At least one field is required");
export const memberSchema = z.object({ userId: z.string().uuid() });
export const teamListSchema = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });
