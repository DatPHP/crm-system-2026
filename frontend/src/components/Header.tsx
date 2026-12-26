import { Menu, LogOut, User, Building2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/auth.store";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import ConnectionStatus from "./ConnectionStatus";
import ThemeToggle from "./ThemeToggle";
import { userService } from "../services/user.service";
import NotificationBell from "./NotificationBell";

export default function Header({
  onToggleSidebar,
}: {
  onToggleSidebar: () => void;
}) {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Fetch profile để lấy avatar realtime
  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: userService.getProfile,
    enabled: !!user,
    staleTime: 1000 * 60 * 5, // cache 5 phút
  });

  // Đồng bộ store với profile mới nhất (phiên cũ trước Phase C chưa có tenant,
  // hoặc vai trò / quyền platform vừa thay đổi) → Sidebar hiển thị đúng menu.
  useEffect(() => {
    if (!profile || !user) return;
    const tenant = profile.tenant ?? null;
    if (
      user.role !== profile.role ||
      user.isPlatformAdmin !== (profile.isPlatformAdmin ?? false) ||
      user.tenant?.id !== tenant?.id ||
      user.tenant?.name !== tenant?.name
    ) {
      useAuthStore.setState({
        user: {
          ...user,
          role: profile.role,
          isPlatformAdmin: profile.isPlatformAdmin ?? false,
          tenant,
        },
      });
    }
  }, [profile, user]);

  const handleLogout = async () => {
    await logout();
    toast.success("Đã đăng xuất");
    navigate("/login");
  };

  const displayName = profile?.name || user?.name || "Admin";
  const displayAvatar = profile?.avatar || null;
  // Tên công ty (tenant) đang làm việc — luôn thấy rõ mình đang ở công ty nào
  const companyName = profile?.tenant?.name ?? user?.tenant?.name;
  const plan = profile?.tenant?.plan ?? user?.tenant?.plan;
  const initials = displayName.charAt(0).toUpperCase();

  return (
    <header
      className="
      h-16 bg-white dark:bg-gray-800
      border-b border-gray-200 dark:border-gray-700
      flex items-center justify-between px-4
      shadow-sm transition-colors duration-200
    "
    >
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
          className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300"
        >
          <Menu size={20} />
        </button>
        {companyName && (
          <div
            data-testid="company-name"
            className="flex items-center gap-2 min-w-0 text-sm text-gray-700 dark:text-gray-200"
          >
            <Building2 size={16} className="shrink-0 text-blue-600 dark:text-blue-400" />
            <span className="font-semibold truncate max-w-[12rem] sm:max-w-xs" title={companyName}>
              {companyName}
            </span>
            {plan && (
              <span className="hidden sm:inline px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                {plan}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <ConnectionStatus />
        <ThemeToggle />
        <NotificationBell />

        <div className="relative">
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2 p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            {/* Avatar */}
            <div className="w-8 h-8 rounded-full overflow-hidden bg-blue-600 flex items-center justify-center text-white text-sm font-bold">
              {displayAvatar ? (
                <img
                  src={displayAvatar}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>
            <span className="text-sm font-medium text-gray-700 dark:text-gray-200 hidden sm:block">
              {displayName}
            </span>
          </button>

          {dropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setDropdownOpen(false)}
              />
              <div
                className="
                absolute right-0 mt-1 w-48 z-50
                bg-white dark:bg-gray-800
                rounded-lg shadow-lg
                border border-gray-200 dark:border-gray-700
              "
              >
                {/* Avatar preview in dropdown */}
                <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-blue-600 flex items-center justify-center text-white font-bold shrink-0">
                      {displayAvatar ? (
                        <img
                          src={displayAvatar}
                          alt={displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{initials}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                        {displayName}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                        {profile?.email}
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  className="flex items-center gap-2 w-full px-4 py-2.5 text-sm
                    text-gray-700 dark:text-gray-200
                    hover:bg-gray-50 dark:hover:bg-gray-700"
                  onClick={() => {
                    setDropdownOpen(false);
                    navigate("/profile");
                  }}
                >
                  <User size={16} /> Profile
                </button>
                <hr className="border-gray-200 dark:border-gray-700" />
                <button
                  className="flex items-center gap-2 w-full px-4 py-2.5 text-sm
                    text-red-500 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-b-lg"
                  onClick={handleLogout}
                >
                  <LogOut size={16} /> Logout
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
