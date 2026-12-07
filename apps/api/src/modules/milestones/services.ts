import type { Prisma } from "@prisma/client";
import { milestoneRepository } from "./repositories";

export const milestoneService = {
  projectExists(orgId: string, projectId: string) { return milestoneRepository.projectExists(orgId, projectId); },
  list(orgId: string, projectId: string, args: { page: number; pageSize: number; status?: string }) { return milestoneRepository.list(orgId, projectId, args); },
  get(orgId: string, projectId: string, id: string) { return milestoneRepository.get(orgId, projectId, id); },
  create(orgId: string, projectId: string, data: Omit<Prisma.MilestoneCreateInput, "org" | "project">) { return milestoneRepository.create(orgId, projectId, data); },
  update(orgId: string, projectId: string, id: string, data: Prisma.MilestoneUpdateInput) { return milestoneRepository.update(orgId, projectId, id, data); },
  delete(orgId: string, projectId: string, id: string) { return milestoneRepository.delete(orgId, projectId, id); },
};
