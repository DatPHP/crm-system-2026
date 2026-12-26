import { describe, expect, it } from "vitest";
import { canManage } from "./team-rules";
import type { TeamMember } from "../services/team.service";

const member = (id: number, role: TeamMember["role"]): TeamMember => ({
  id,
  role,
  name: `m${id}`,
  email: `m${id}@x.y`,
  avatar: null,
  isActive: true,
  createdAt: "",
});

describe("canManage (mirrors backend rules)", () => {
  const owner = { id: 1, role: "SUPER_ADMIN" };
  const admin = { id: 2, role: "ADMIN" };

  it("nobody manages themselves", () => {
    expect(canManage(owner, member(1, "SUPER_ADMIN"))).toBe(false);
    expect(canManage(admin, member(2, "ADMIN"))).toBe(false);
  });

  it("the company owner can never be locked", () => {
    expect(canManage(owner, member(9, "SUPER_ADMIN"))).toBe(false);
    expect(canManage(admin, member(1, "SUPER_ADMIN"))).toBe(false);
  });

  it("owner manages ADMIN and STAFF", () => {
    expect(canManage(owner, member(3, "ADMIN"))).toBe(true);
    expect(canManage(owner, member(4, "STAFF"))).toBe(true);
  });

  it("ADMIN manages only STAFF", () => {
    expect(canManage(admin, member(3, "ADMIN"))).toBe(false);
    expect(canManage(admin, member(4, "STAFF"))).toBe(true);
  });

  it("STAFF / anonymous manage nobody", () => {
    expect(canManage({ id: 5, role: "STAFF" }, member(4, "STAFF"))).toBe(false);
    expect(canManage(null, member(4, "STAFF"))).toBe(false);
  });
});
