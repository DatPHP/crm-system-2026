import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { onSessionEnd } from "../lib/session";

// Bỏ đúng hậu tố "/api" ở cuối (không đụng tới host như "api.example.com")
export function toSocketUrl(apiUrl: string | undefined): string {
  return apiUrl
    ? apiUrl.replace(/\/api\/?$/, "")
    : "https://crm-system-2026-5nqq.onrender.com";
}

const SOCKET_URL = toSocketUrl(import.meta.env.VITE_API_URL);

// ─── Một kết nối dùng chung cho cả tab ─────────────────
let sharedSocket: Socket | null = null;
let subscribers = 0;

function getSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io(SOCKET_URL, {
      autoConnect: false,
      transports: ["websocket", "polling"],
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
      // Đọc token MỖI lần (re)connect → luôn dùng access token mới nhất sau refresh.
      // Server chỉ cho socket vào phòng của đúng công ty trong token.
      auth: (cb) => cb({ token: localStorage.getItem("accessToken") ?? "" }),
    });
  }
  return sharedSocket;
}

// Đăng xuất / bị khoá → ngắt realtime ngay, phiên sau tạo kết nối mới
onSessionEnd(() => {
  sharedSocket?.disconnect();
});

export function useSocket() {
  const [socket] = useState(getSocket);
  const [connected, setConnected] = useState(() => socket.connected);

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      console.log("🔌 WebSocket connected");
    };
    const onDisconnect = () => {
      setConnected(false);
      console.log("🔌 WebSocket disconnected");
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    subscribers++;
    if (subscribers === 1) socket.connect();

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      subscribers--;
      // Ngắt khi component cuối cùng dùng socket unmount
      if (subscribers === 0) socket.disconnect();
    };
  }, [socket]);

  return { socket, connected };
}
