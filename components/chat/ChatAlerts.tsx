import { useEffect } from "react";
import { usePathname, useRouter } from "expo-router";
import { API_WS_BASE } from "@/config/api";
import { useAuth } from "@/contexts/AuthContext";
import { authService } from "@/services/auth.service";
import { useToast } from "@/components/ui/ToastBanner";

export function ChatAlerts() {
  const { isAuthenticated, user } = useAuth();
  const pathname = usePathname();
  const isMessaging = pathname === "/Messages";
  const router = useRouter();
  const { showToast } = useToast();
  useEffect(() => {
    if (!isAuthenticated || isMessaging) return;
    let active = true;
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let delay = 2000;
    const connect = () => {
      const token = authService.getToken();
      if (!active || !token) return;
      socket = new WebSocket(`${API_WS_BASE}/ws/chat`, ["h2m-chat-v1", `h2m-auth.${token}`]);
      socket.onopen = () => { delay = 2000; };
      socket.onclose = () => {
        if (!active) return;
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      };
      socket.onmessage = ({ data }) => {
        try {
          const event = JSON.parse(String(data));
          if (!active || typeof event.threadId !== "string") return;
          if (event.type !== "dealer_handoff" && (event.type !== "direct_message" || event.message?.sender !== "counterparty")) return;
          const threadId: string = event.threadId;
          showToast("New Hand2Mart message", "Tap to open the conversation.", "info", () => {
            router.push({ pathname: "/Messages", params: { threadId } });
          });
        } catch {
          // Ignore invalid frames from a disconnected or outdated peer.
        }
      };
    };
    connect();
    return () => { active = false; clearTimeout(retry); socket?.close(); };
  }, [isAuthenticated, isMessaging, router, showToast, user?.id]);
  return null;
}
