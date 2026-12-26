import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, Power } from "lucide-react";
import { platformService } from "../services/platform.service";
import { useAuthStore } from "../store/auth.store";
import LoadingSpinner from "../components/LoadingSpinner";
import { apiErrorMessage } from "../lib/api-error";

/**
 * Trang của người vận hành nền tảng (users.isPlatformAdmin): danh sách công ty
 * + tạm ngưng / kích hoạt. Chỉ hiển thị số liệu tổng, không xem dữ liệu nghiệp vụ.
 */
export default function PlatformPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const { data: tenants = [], isLoading } = useQuery({
    queryKey: ["platform-tenants"],
    queryFn: platformService.listTenants,
  });

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) =>
      platformService.setTenantStatus(id, isActive),
    onSuccess: (t) => {
      queryClient.invalidateQueries({ queryKey: ["platform-tenants"] });
      toast.success(t.isActive ? `Đã kích hoạt ${t.name}` : `Đã tạm ngưng ${t.name}`);
    },
    onError: (err) =>
      toast.error(apiErrorMessage(err, "Không thể đổi trạng thái")),
  });

  const confirmToggle = (id: number, name: string, isActive: boolean) => {
    if (
      !isActive &&
      !window.confirm(
        `Tạm ngưng "${name}"? Mọi người dùng của công ty này sẽ bị đăng xuất ngay.`,
      )
    ) {
      return;
    }
    toggle.mutate({ id, isActive });
  };

  return (
    <div className="space-y-6 text-left">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <Building2 size={24} /> Platform — Companies
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {tenants.length} công ty trên nền tảng.
        </p>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-x-auto">
        {isLoading ? (
          <div className="p-8">
            <LoadingSpinner />
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-900/40 text-gray-500 dark:text-gray-400">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Company</th>
                <th className="text-left px-4 py-3 font-medium">Plan</th>
                <th className="text-right px-4 py-3 font-medium">Users</th>
                <th className="text-right px-4 py-3 font-medium">Customers</th>
                <th className="text-right px-4 py-3 font-medium">Orders</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map((t) => {
                const isOwn = t.id === user?.tenant?.id;
                return (
                  <tr key={t.id} className="border-t border-gray-100 dark:border-gray-700">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900 dark:text-white">{t.name}</p>
                      <p className="text-gray-500 dark:text-gray-400 text-xs">{t.slug}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-200">{t.plan}</td>
                    <td className="px-4 py-3 text-right text-gray-900 dark:text-gray-100">{t.counts.users}</td>
                    <td className="px-4 py-3 text-right text-gray-900 dark:text-gray-100">{t.counts.customers}</td>
                    <td className="px-4 py-3 text-right text-gray-900 dark:text-gray-100">{t.counts.orders}</td>
                    <td className="px-4 py-3">
                      {t.isActive ? (
                        <span className="text-green-600 dark:text-green-400">Active</span>
                      ) : (
                        <span className="text-red-500">Suspended</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => confirmToggle(t.id, t.name, !t.isActive)}
                        disabled={isOwn || toggle.isPending}
                        title={isOwn ? "Không thể tạm ngưng công ty của chính bạn" : undefined}
                        aria-label={`${t.isActive ? "Suspend" : "Activate"} ${t.name}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Power size={14} />
                        {t.isActive ? "Suspend" : "Activate"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
