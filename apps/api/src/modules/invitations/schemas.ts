import { z } from "zod";
export const invitationCreateSchema = z.object({ email: z.string().email(), role: z.enum(["PROJECT_MANAGER", "MEMBER", "AUDITOR"]), expiresAt: z.string().datetime({ offset: true }) });
export const invitationAcceptSchema = z.object({ token: z.string().min(20), password: z.string().min(8) });
export const invitationIdSchema = z.object({ id: z.string().uuid() });
