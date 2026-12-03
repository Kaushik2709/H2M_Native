import { requestRoute } from "@/services/route-request";
import type { ChatAttachment } from "@/services/chat-attachments.service";
import type { ChatThread } from "@/types";

export interface AssistantAction {
  type: "connect_dealer";
  label?: string;
  listing_id?: string;
  text?: string;
}

export const assistantService = {
  createSession(listingId?: string) {
    return requestRoute<ChatThread>({ path: "/api/chat/sessions", method: "POST", body: { listing_id: listingId } });
  },
  loadSession(id: string) {
    return requestRoute<ChatThread>({ path: `/api/chat/session?thread_id=${encodeURIComponent(id)}` });
  },
  sendTurn(id: string, text: string, messageId: string, listingId?: string, attachment?: ChatAttachment) {
    return requestRoute<{ thread: ChatThread; actions?: AssistantAction[] }>({
      path: "/api/chat/turn", method: "POST",
      body: {
        session_id: id, message_id: messageId, type: attachment?.type || "text",
        text, listing_id: listingId, media_url: attachment?.media_url,
      },
    });
  },
  connectDealer(id: string) {
    return requestRoute<{ buyerThreadId: string }>({ path: `/api/chat/sessions/${encodeURIComponent(id)}/connect-dealer`, method: "POST" });
  },
  resumeAgent(id: string) {
    return requestRoute<ChatThread>({ path: `/api/chat/sessions/${encodeURIComponent(id)}/resume-agent`, method: "POST" });
  },
};
