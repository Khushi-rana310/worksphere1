import { z } from "zod";

const status = z.string().trim().min(1).max(50);
export const milestoneParamsSchema = z.object({ projectId: z.string().uuid(), id: z.string().uuid().optional() });
export const milestoneListSchema = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20), status: status.optional() });
const dueDate = z.string().datetime({ offset: true }).nullable().optional();
export const milestoneCreateSchema = z.object({ name: z.string().trim().min(1).max(255), description: z.string().max(5000).nullable().optional(), status: status.optional(), dueDate });
export const milestoneUpdateSchema = milestoneCreateSchema.partial().refine((value) => Object.keys(value).length > 0, "At least one field is required");
