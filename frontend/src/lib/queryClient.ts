import { QueryClient } from "@tanstack/react-query";

// Một QueryClient dùng chung để có thể xoá sạch cache khi đổi phiên đăng nhập
// (tránh user/công ty mới thấy dữ liệu cache của phiên trước).
export const queryClient = new QueryClient();
