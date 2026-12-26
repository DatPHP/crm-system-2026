import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSocket } from "./useSocket";

interface OrderCreatedEvent {
  orderCode: string;
  totalPrice: number | string;
  customerName: string;
}

interface OrderUpdatedEvent {
  id: number;
  orderCode: string;
  status: string;
}

interface NotificationEvent {
  message: string;
  type: "success" | "info" | "warning";
}

export function useRealtime() {
  const { socket, connected } = useSocket();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!socket) return;

    // Khi có order mới → invalidate queries
    const onOrderCreated = (data: OrderCreatedEvent) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success(`🛒 New order: ${data.orderCode}`, {
        description: `$${Number(data.totalPrice).toLocaleString()} — ${data.customerName}`,
        duration: 5000,
      });
    };

    // Khi order status thay đổi
    const onOrderUpdated = (data: OrderUpdatedEvent) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["order", String(data.id)] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.info(`📦 Order ${data.orderCode}: ${data.status}`, {
        duration: 4000,
      });
    };

    // Dashboard stats update
    const onDashboardUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    };

    // General notifications
    const onNotification = (data: NotificationEvent) => {
      if (data.type === "success") toast.success(data.message);
      if (data.type === "warning") toast.warning(data.message);
      if (data.type === "info") toast.info(data.message);
    };

    socket.on("order:created", onOrderCreated);
    socket.on("order:updated", onOrderUpdated);
    socket.on("dashboard:updated", onDashboardUpdated);
    socket.on("notification", onNotification);

    // Gỡ đúng handler của hook này — socket được dùng chung
    return () => {
      socket.off("order:created", onOrderCreated);
      socket.off("order:updated", onOrderUpdated);
      socket.off("dashboard:updated", onDashboardUpdated);
      socket.off("notification", onNotification);
    };
  }, [socket, queryClient]);

  return { connected };
}
