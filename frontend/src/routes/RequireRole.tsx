import { Navigate } from "react-router-dom";
import { useAuthStore } from "../store/auth.store";

/**
 * Chặn route theo vai trò ở client (UX). Quyền thật luôn được kiểm tra ở API.
 *  - roles: vai trò trong công ty được phép vào
 *  - platformAdmin: chỉ người vận hành nền tảng
 */
export default function RequireRole({
  roles,
  platformAdmin,
  children,
}: {
  roles?: string[];
  platformAdmin?: boolean;
  children: React.ReactNode;
}) {
  const user = useAuthStore((s) => s.user);

  const allowed = platformAdmin
    ? user?.isPlatformAdmin === true
    : !roles || (!!user && roles.includes(user.role));

  if (!allowed) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}
