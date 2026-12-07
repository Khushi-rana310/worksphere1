import { z } from "zod";
const uuid = z.string().uuid();
const status = z.enum(["TODO", "IN_PROGRESS", "DONE"]);
const date = z.string().datetime({ offset: true }).nullable().optional();
export const taskIdSchema = z.object({ id: uuid });
export const taskListSchema = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20), projectId: uuid.optional(), milestoneId: uuid.optional(), parentTaskId: uuid.optional(), status: status.optional(), assigneeId: uuid.optional() });
export const taskCreateSchema = z.object({ projectId: uuid, milestoneId: uuid.optional(), parentTaskId: uuid.nullable().optional(), title: z.string().trim().min(1).max(255), description: z.string().max(5000).nullable().optional(), status: status.optional(), assigneeId: uuid.nullable().optional(), dueDate: date });
export const taskUpdateSchema = taskCreateSchema.omit({ projectId: true }).partial().extend({ version: z.number().int().min(1) }).refine((value) => Object.keys(value).some((key) => key !== "version"), "At least one field is required");
