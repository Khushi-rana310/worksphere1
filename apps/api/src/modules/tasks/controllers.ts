import type { Request, Response } from "express";
import { notFound, validationError } from "../../middleware/errors";
import { tokenContext } from "../shared";
import { taskCreateSchema, taskIdSchema, taskListSchema, taskUpdateSchema } from "./schemas";
import { taskService } from "./services";
export async function listTasks(req: Request, res: Response) { const c = tokenContext(req, res); if (!c) return; const q = taskListSchema.safeParse(req.query); if (!q.success) return validationError(res, q.error); const [data, total] = await taskService.list(c.orgId, q.data); res.json({ data, pagination: { page: q.data.page, pageSize: q.data.pageSize, total, totalPages: Math.ceil(total / q.data.pageSize) } }); }
export async function getTask(req: Request, res: Response) { const c = tokenContext(req, res); if (!c) return; const p = taskIdSchema.safeParse(req.params); if (!p.success) return validationError(res, p.error); const data = await taskService.get(c.orgId, p.data.id); if (!data) return notFound(res); res.json({ data }); }
export async function createTask(req: Request, res: Response) { const c = tokenContext(req, res); if (!c) return; const p = taskCreateSchema.safeParse(req.body); if (!p.success) return validationError(res, p.error); const result = await taskService.create(c.orgId, c.actorId, { ...p.data, dueDate: p.data.dueDate ? new Date(p.data.dueDate) : null } as never, res.locals.requestId); if ("error" in result) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: result.error, requestId: res.locals.requestId } }); res.status(201).json({ data: result.task }); }
export async function updateTask(req: Request, res: Response) {
  const c = tokenContext(req, res); if (!c) return;
  const p = taskIdSchema.safeParse(req.params); const body = taskUpdateSchema.safeParse(req.body);
  if (!p.success) return validationError(res, p.error); if (!body.success) return validationError(res, body.error);
  const { version, dueDate, ...fields } = body.data;
  const result = await taskService.update(c.orgId, c.actorId, c.role, p.data.id, version, { ...fields, ...(dueDate !== undefined ? { dueDate: dueDate ? new Date(dueDate) : null } : {}) }, res.locals.requestId);
  if (result.kind === "not_found") return notFound(res);
  if (result.kind === "forbidden") return res.status(403).json({ error: { code: "FORBIDDEN", message: "Forbidden", requestId: res.locals.requestId } });
  if (result.kind === "validation") return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: result.error, requestId: res.locals.requestId } });
  if (result.kind === "conflict") return res.status(409).json({ error: { code: "CONFLICT", message: "Task was updated by another request", requestId: res.locals.requestId, details: { currentTask: result.currentTask } } });
  res.json({ data: result.task });
}
export async function getTaskActivity(req: Request, res: Response) {
  const c = tokenContext(req, res); if (!c) return;
  const p = taskIdSchema.safeParse({ id: req.params.taskId }); const q = taskListSchema.pick({ page: true, pageSize: true }).safeParse(req.query);
  if (!p.success) return validationError(res, p.error); if (!q.success) return validationError(res, q.error);
  if (!(await taskService.get(c.orgId, p.data.id))) return notFound(res);
  const [data, total] = await taskService.activity(c.orgId, p.data.id, q.data);
  res.json({ data, pagination: { page: q.data.page, pageSize: q.data.pageSize, total, totalPages: Math.ceil(total / q.data.pageSize) } });
}
export async function deleteTask(req: Request, res: Response) { const c = tokenContext(req, res); if (!c) return; const p = taskIdSchema.safeParse(req.params); if (!p.success) return validationError(res, p.error); if (!(await taskService.delete(c.orgId, p.data.id)).count) return notFound(res); res.status(204).send(); }
