import { teamRepository } from "./repositories";
export const teamService = {
  list: teamRepository.list, get: teamRepository.get,
  async create(orgId: string, name: string, memberIds: string[]) { const members = await teamRepository.usersInOrg(orgId, memberIds); if (members.length !== new Set(memberIds).size) return { error: "All team members must belong to the organization" } as const; return { data: await teamRepository.create(orgId, name, memberIds) } as const; },
  update: teamRepository.update, delete: teamRepository.delete, usersInOrg: teamRepository.usersInOrg,
  async addMember(orgId: string, teamId: string, userId: string) { if (!(await teamRepository.usersInOrg(orgId, [userId])).length) return false; await teamRepository.addMember(orgId, teamId, userId); return true; },
  removeMember: teamRepository.removeMember,
};
