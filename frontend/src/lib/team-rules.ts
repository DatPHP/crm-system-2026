import type { TeamMember } from "../services/team.service";

/** Có được khoá/mở khoá thành viên này không — khớp đúng luật ở backend. */
export function canManage(
  actor: { id: number; role: string } | null,
  member: Pick<TeamMember, "id" | "role">,
): boolean {
  if (!actor || actor.id === member.id) return false;
  if (member.role === "SUPER_ADMIN") return false;
  if (actor.role === "ADMIN") return member.role === "STAFF";
  return actor.role === "SUPER_ADMIN";
}
