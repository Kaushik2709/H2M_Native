import { randomUUID } from "expo-crypto";
import type { ChatAttachment } from "./chat-attachments.service";
import type { ChatDocumentKind, ChatFeedback, ApiResponse, ChatMessage, ChatThread } from "../types";
import { requestRoute } from "./route-request";
import { assistantService } from "./assistant.service";

export type { ChatThread, ChatMessage, ApiResponse };

export const chatService = {
  getSessions(intentClass = "all") {
    const query = intentClass === "all" ? "" : `?class=${encodeURIComponent(intentClass)}`;
    return requestRoute<ChatThread[]>({ path: `/api/chat/sessions${query}`, timeoutMs: 20_000 });
  },

  getDealerInbox() {
    return requestRoute<ChatThread[]>({ path: "/api/chat/inbox/dealer", timeoutMs: 20_000 });
  },

  getUnread() {
    return requestRoute<
      { threadId: string; unreadCount: number; neverOpened?: boolean; lastMessageAt?: string }[]
    >({
      path: "/api/chat/unread",
      timeoutMs: 20_000,
    });
  },

  getSession(threadId: string) {
    return assistantService.loadSession(threadId);
  },

  connectDealer(listingId: string, text?: string, messageId?: string, agentThreadId?: string) {
    return requestRoute<{
      threadId: string;
      dealerThreadId?: string;
      listingId: string;
      dealer?: { name: string };
      reused?: boolean;
      message?: ChatMessage;
    }>({
      path: "/api/chat/connect-dealer",
      method: "POST",
      timeoutMs: 25_000,
      body: { listing_id: listingId, text, message_id: messageId, agent_thread_id: agentThreadId },
    });
  },

  feedback(id: string, value: ChatFeedback | null) {
    return requestRoute({
      path: `/api/chat/messages/${encodeURIComponent(id)}/feedback`,
      method: "POST",
      body: { value },
    });
  },
  requestDocuments(listingId: string, kinds: string[], agentThreadId?: string) {
    return requestRoute<{ threadId: string }>({
      path: "/api/chat/request-documents",
      method: "POST",
      body: { listing_id: listingId, kinds, agent_thread_id: agentThreadId },
    });
  },
  shareDocument(id: string, documentId: string, messageId: string, kind?: ChatDocumentKind) {
    return requestRoute<ChatMessage>({
      path: `/api/chat/sessions/${encodeURIComponent(id)}/share-document`,
      method: "POST",
      body: { documentId, kind, message_id: messageId },
    });
  },
  sendDirectMessage(
    threadId: string,
    text: string,
    messageId = randomUUID(),
    attachment?: ChatAttachment,
    kind?: ChatDocumentKind,
  ) {
    return requestRoute<ChatMessage>({
      path: `/api/chat/sessions/${encodeURIComponent(threadId)}/direct-messages`,
      method: "POST",
      timeoutMs: 25_000,
      body: {
        document_kind: kind,
        text,
        type: attachment?.type || "text",
        media_url: attachment?.media_url,
        message_id: messageId,
      },
    });
  },

  markRead(threadId: string, upTo?: string) {
    return requestRoute<{ threadId: string; lastReadAt: string }>({
      path: `/api/chat/sessions/${encodeURIComponent(threadId)}/read`,
      method: "POST",
      timeoutMs: 20_000,
      body: { upTo },
    });
  },
};
