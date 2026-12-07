import { Router } from "express";
import { authenticate, requireRole } from "../../auth/middleware";
import { createMilestone, deleteMilestone, getMilestone, listMilestones, updateMilestone } from "./controllers";

export function createMilestoneRouter(): Router {
  const router = Router({ mergeParams: true });
  router.use(authenticate);
  router.get("/", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"), listMilestones);
  router.get("/:id", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"), getMilestone);
  router.post("/", requireRole("OWNER", "PROJECT_MANAGER"), createMilestone);
  router.patch("/:id", requireRole("OWNER", "PROJECT_MANAGER"), updateMilestone);
  router.delete("/:id", requireRole("OWNER", "PROJECT_MANAGER"), deleteMilestone);
  return router;
}
