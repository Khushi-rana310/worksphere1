import { Router } from "express";
import { authenticate, requireRole } from "../../auth/middleware";
import { createProject, deleteProject, getProject, listProjects, updateProject } from "./controllers";

export function createProjectRouter(): Router {
  const router = Router();
  router.use(authenticate);
  router.get("/", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"), listProjects);
  router.get("/:id", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"), getProject);
  router.post("/", requireRole("OWNER", "PROJECT_MANAGER"), createProject);
  router.patch("/:id", requireRole("OWNER", "PROJECT_MANAGER"), updateProject);
  router.delete("/:id", requireRole("OWNER", "PROJECT_MANAGER"), deleteProject);
  return router;
}
