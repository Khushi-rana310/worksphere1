import type { Prisma } from "@prisma/client";
import { prisma } from "../../db";
import { projectRepository } from "./repositories";

export const projectService = {
  list(orgId: string, args: { page: number; pageSize: number; status?: string }) { return projectRepository.list(orgId, args); },
  get(orgId: string, id: string) { return projectRepository.get(orgId, id); },
  async create(orgId: string, actorId: string, data: Omit<Prisma.ProjectCreateInput, "org">) { const project = await projectRepository.create(orgId, data); await prisma.auditEvent.create({ data: { orgId, actorId, action: "CREATE", entityType: "PROJECT", entityId: project.id, metadata: {} } }); return project; },
  async update(orgId: string, actorId: string, id: string, data: Prisma.ProjectUpdateInput) { const project = await projectRepository.update(orgId, id, data); if (!project) return null; await prisma.auditEvent.create({ data: { orgId, actorId, action: "UPDATE", entityType: "PROJECT", entityId: id, metadata: { fields: Object.keys(data) } } }); return project; },
  async delete(orgId: string, actorId: string, id: string) { const project = await projectRepository.get(orgId, id); if (!project) return false; await projectRepository.delete(orgId, id); await prisma.auditEvent.create({ data: { orgId, actorId, action: "DELETE", entityType: "PROJECT", entityId: id, metadata: {} } }); return true; },
};
