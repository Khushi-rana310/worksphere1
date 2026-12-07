import { Router } from "express";
import { authenticate, requireRole } from "../../auth/middleware";
import { acceptInvitation, createInvitation } from "./controllers";
export function createInvitationRouter() { const r = Router(); r.post("/accept", acceptInvitation); r.post("/", authenticate, requireRole("OWNER", "PROJECT_MANAGER"), createInvitation); return r; }
