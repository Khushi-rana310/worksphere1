import { Router } from "express";
import { authenticate, requireRole } from "../../auth/middleware";
import { createTask, deleteTask, getTask, getTaskActivity, listTasks, updateTask } from "./controllers";
export function createTaskRouter() { const r = Router(); r.use(authenticate); r.get("/", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"), listTasks); r.get("/:taskId/activity", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"), getTaskActivity); r.get("/:id", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"), getTask); r.post("/", requireRole("OWNER", "PROJECT_MANAGER"), createTask); r.patch("/:id", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER"), updateTask); r.delete("/:id", requireRole("OWNER", "PROJECT_MANAGER"), deleteTask); return r; }
