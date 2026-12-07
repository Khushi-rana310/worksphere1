import { Router } from "express";
import { authenticate, requireRole } from "../../auth/middleware";
import { createComment, deleteComment, getComment, listComments, updateComment } from "./controllers";
export function createCommentRouter() { const r = Router({ mergeParams: true }); r.use(authenticate); r.get("/", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"), listComments); r.get("/:id", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER", "AUDITOR"), getComment); r.post("/", requireRole("OWNER", "PROJECT_MANAGER", "MEMBER"), createComment); r.patch("/:id", requireRole("OWNER", "PROJECT_MANAGER"), updateComment); r.delete("/:id", requireRole("OWNER", "PROJECT_MANAGER"), deleteComment); return r; }
