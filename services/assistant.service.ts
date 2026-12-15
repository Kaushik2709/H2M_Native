import { authService } from "@/services/auth.service";
import { requestRoute } from "@/services/route-request";
import type { ChatAttachment } from "@/services/chat-attachments.service";
import type { ChatMessage, ChatThread } from "@/types";

export interface AssistantAction {
  type: "connect_dealer" | "reply";
  label?: string;
  listing_id?: string;
  text?: string;
}

type TurnResult = {
  cards?: ChatMessage["cards"];
  quick_replies?: ChatMessage["quick_replies"];
  comparison?: ChatMessage["comparison"];
  thread?: ChatThread;
  session?: ChatThread;
  replies?: string[];
  actions?: AssistantAction[];
};

export function normalizeThread(thread: ChatThread): ChatThread {
  return {
    ...thread,
    engineRole: thread.engineRole ?? thread.role,
    engineState: thread.engineState ?? thread.state,
    listingId: thread.listingId ?? thread.active_listing_id,
    activeDealId: thread.activeDealId ?? thread.active_deal_id,
  };
}

export const assistantService = {
  createSession(listingId?: string, entryId?: string) {
    return requestRoute<ChatThread>({
      path: "/api/chat/sessions",
      method: "POST",
      body: { listing_id: listingId, entry_id: entryId },
      timeoutMs: 20_000,
    });
  },
  async loadSession(id: string) {
    const result = await requestRoute<ChatThread>({
      path: `/api/chat/session?thread_id=${encodeURIComponent(id)}`,
      timeoutMs: 20_000,
    });
    return { ...result, data: result.data && normalizeThread(result.data) };
  },
  async sendTurn(
    id: string,
    text: string,
    messageId: string,
    listingId?: string,
    attachment?: ChatAttachment,
    dealId?: string,
  ) {
    const identity = authService.getIdentityVersion();
    const request = () =>
      requestRoute<TurnResult>({
        path: "/api/chat/turn",
        method: "POST",
        timeoutMs: 95_000,
        body: {
          session_id: id,
          message_id: messageId,
          type: attachment?.type || "text",
          text,
          listing_id: listingId,
          media_url: attachment?.media_url,
          deal_id: dealId,
        },
      });
    // Reuse the original ID so a saved turn resumes instead of duplicating the message.
    const first = await request();
    const result =
      first.status === 503 && authService.getIdentityVersion() === identity ? await request() : first;
    const data = result.data;
    if (!data) return { ...result, data: undefined };
    const thread = normalizeThread({
      status: "active",
      ...data.session,
      ...data.thread,
      id,
      messages: data.thread?.messages ?? data.session?.messages,
    });
    return { ...result, data: { ...data, thread } };
  },
  connectDealer(id: string) {
    return requestRoute<{ buyerThreadId: string }>({
      path: `/api/chat/sessions/${encodeURIComponent(id)}/connect-dealer`,
      method: "POST",
    });
  },
  async resumeAgent(id: string) {
    const result = await requestRoute<ChatThread>({
      path: `/api/chat/sessions/${encodeURIComponent(id)}/ask-agent`,
      method: "POST",
    });
    return { ...result, data: result.data && normalizeThread(result.data) };
  },
};

export function mergeTurnMessages(
  thread: ChatThread,
  previous: ChatMessage[],
  outgoing: ChatMessage,
  replies?: string[],
) {
  if (thread.messages?.length) return thread;
  const messages = previous.filter((message) => message.id !== outgoing.id);
  messages.push(outgoing);
  replies?.forEach((text, index) => {
    if (typeof text !== "string" || !text.trim()) return;
    messages.push({
      id: `${outgoing.id}:reply:${index}`,
      direction: "outbound",
      sender: "agent",
      text,
      type: "text",
      timestamp: outgoing.timestamp,
    });
  });
  return { ...thread, messages };
}
