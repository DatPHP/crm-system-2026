import api from "../lib/axios";

export type MemberRole = "SUPER_ADMIN" | "ADMIN" | "STAFF";

export interface TeamMember {
  id: number;
  name: string;
  email: string;
  role: MemberRole;
  avatar: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface InviteMemberInput {
  name: string;
  email: string;
  password: string;
  role: "ADMIN" | "STAFF";
}

export const teamService = {
  list: (): Promise<TeamMember[]> => api.get("/users").then((r) => r.data),

  invite: (data: InviteMemberInput): Promise<TeamMember> =>
    api.post("/users", data).then((r) => r.data),

  setStatus: (id: number, isActive: boolean): Promise<TeamMember> =>
    api.patch(`/users/${id}/status`, { isActive }).then((r) => r.data),
};
