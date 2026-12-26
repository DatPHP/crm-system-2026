import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Lock, Unlock, UserPlus, Users } from "lucide-react";
import { teamService } from "../services/team.service";
import { useAuthStore } from "../store/auth.store";
import LoadingSpinner from "../components/LoadingSpinner";
import { apiErrorMessage as errorMessage } from "../lib/api-error";
import { canManage } from "../lib/team-rules";

const inviteSchema = z.object({
  name: z.string().trim().min(2, "Tên tối thiểu 2 ký tự").max(100),
  email: z.string().trim().email("Email không hợp lệ"),
  password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự").max(72),
  role: z.enum(["STAFF", "ADMIN"]),
});
type InviteForm = z.infer<typeof inviteSchema>;

const roleBadge: Record<string, string> = {
  SUPER_ADMIN:
    "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
  ADMIN: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  STAFF: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200",
};

const inputClass =
  "w-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

export default function TeamPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [showInvite, setShowInvite] = useState(false);
  const isOwner = user?.role === "SUPER_ADMIN";

  const { data: members = [], isLoading } = useQuery({
    queryKey: ["team"],
    queryFn: teamService.list,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteForm>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { role: "STAFF" },
  });

  const inviteMutation = useMutation({
    mutationFn: teamService.invite,
    onSuccess: (member) => {
      queryClient.invalidateQueries({ queryKey: ["team"] });
      toast.success(`Đã thêm ${member.name} vào công ty`);
      reset({ role: "STAFF", name: "", email: "", password: "" });
      setShowInvite(false);
    },
    onError: (err) => toast.error(errorMessage(err, "Không thể mời thành viên")),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) =>
      teamService.setStatus(id, isActive),
    onSuccess: (member) => {
      queryClient.invalidateQueries({ queryKey: ["team"] });
      toast.success(
        member.isActive ? `Đã mở khoá ${member.name}` : `Đã khoá ${member.name}`,
      );
    },
    onError: (err) => toast.error(errorMessage(err, "Không thể đổi trạng thái")),
  });

  return (
    <div className="space-y-6 text-left">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Users size={24} /> Team members
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Thành viên của {user?.tenant?.name ?? "công ty"}. Chỉ người trong
            công ty mới thấy danh sách này.
          </p>
        </div>
        <button
          onClick={() => setShowInvite((v) => !v)}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm"
        >
          <UserPlus size={16} /> Invite member
        </button>
      </div>

      {showInvite && (
        <form
          onSubmit={handleSubmit((data) => inviteMutation.mutate(data))}
          className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 grid gap-3 sm:grid-cols-2"
        >
          <div>
            <label htmlFor="invite-name" className="text-sm text-gray-600 dark:text-gray-300">
              Full name
            </label>
            <input id="invite-name" {...register("name")} className={inputClass} />
            {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
          </div>
          <div>
            <label htmlFor="invite-email" className="text-sm text-gray-600 dark:text-gray-300">
              Email
            </label>
            <input id="invite-email" type="email" {...register("email")} className={inputClass} />
            {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>}
          </div>
          <div>
            <label htmlFor="invite-password" className="text-sm text-gray-600 dark:text-gray-300">
              Temporary password
            </label>
            <input
              id="invite-password"
              type="password"
              autoComplete="new-password"
              {...register("password")}
              className={inputClass}
            />
            {errors.password && (
              <p className="text-red-500 text-xs mt-1">{errors.password.message}</p>
            )}
          </div>
          <div>
            <label htmlFor="invite-role" className="text-sm text-gray-600 dark:text-gray-300">
              Role
            </label>
            <select id="invite-role" {...register("role")} className={inputClass}>
              <option value="STAFF">Staff</option>
              {/* ADMIN chỉ được thêm STAFF — giống luật ở backend */}
              {isOwner && <option value="ADMIN">Admin</option>}
            </select>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowInvite(false)}
              className="px-4 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={inviteMutation.isPending}
              className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {inviteMutation.isPending ? "Adding..." : "Add member"}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-x-auto">
        {isLoading ? (
          <div className="p-8">
            <LoadingSpinner />
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-900/40 text-gray-500 dark:text-gray-400">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Member</th>
                <th className="text-left px-4 py-3 font-medium">Role</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-t border-gray-100 dark:border-gray-700">
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900 dark:text-white">
                      {m.name}
                      {m.id === user?.id && (
                        <span className="ml-2 text-xs text-gray-400">(you)</span>
                      )}
                    </p>
                    <p className="text-gray-500 dark:text-gray-400">{m.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${roleBadge[m.role] ?? ""}`}>
                      {m.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {m.isActive ? (
                      <span className="text-green-600 dark:text-green-400">Active</span>
                    ) : (
                      <span className="text-red-500">Locked</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canManage(user, m) && (
                      <button
                        onClick={() =>
                          statusMutation.mutate({ id: m.id, isActive: !m.isActive })
                        }
                        disabled={statusMutation.isPending}
                        aria-label={`${m.isActive ? "Lock" : "Unlock"} ${m.name}`}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 ${
                          m.isActive
                            ? "bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-400"
                            : "bg-green-50 text-green-600 hover:bg-green-100 dark:bg-green-900/20 dark:text-green-400"
                        }`}
                      >
                        {m.isActive ? <Lock size={14} /> : <Unlock size={14} />}
                        {m.isActive ? "Lock" : "Unlock"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
