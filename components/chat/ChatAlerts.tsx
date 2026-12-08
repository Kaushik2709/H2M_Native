import { useEffect } from "react";
import { useRouter } from "expo-router";
import { useChatRealtime } from "@/contexts/ChatRealtimeContext";
import { useToast } from "@/components/ui/ToastBanner";

export function ChatAlerts() {
  const { subscribe, isThreadVisible } = useChatRealtime();
  const router = useRouter();
  const { showToast } = useToast();
  useEffect(() => subscribe((event) => {
    if (event.type !== "dealer_handoff" && (event.type !== "direct_message" || event.message.sender !== "counterparty")) return;
    if (isThreadVisible(event.threadId)) return;
    showToast(event.type === "dealer_handoff" ? "New buyer enquiry" : "New Hand2Mart message", "Tap to open the conversation.", "info", () => {
      router.push({ pathname: "/chat", params: { thread: event.threadId } });
    });
  }), [isThreadVisible, router, showToast, subscribe]);
  return null;
}
