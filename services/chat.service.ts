import { randomUUID } from "expo-crypto";
import type { ChatAttachment } from "./chat-attachments.service";
import { authService } from "./auth.service";
import type { ApiResponse, ChatMessage, ChatThread } from "../types";

export type { ChatThread, ChatMessage, ApiResponse };

const makeRequest = async (
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> => {
  return authService.makeAuthenticatedRequest(endpoint, options);
};

export const chatService = {
  getSessions: async (intentClass = "all"): Promise<ApiResponse<ChatThread[]>> => {
    try {
      const response = await makeRequest(
        `/api/chat/sessions?class=${encodeURIComponent(intentClass)}`
      );
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to load conversations",
      };
    }
  },

  async getDealerInbox(): Promise<ApiResponse<ChatThread[]>> {
    try {
      return await (await makeRequest("/api/chat/inbox/dealer")).json();
    } catch {
      return { success: false, error: "Failed to load the dealer inbox." };
    }
  },

  async getUnread(): Promise<ApiResponse<{ threadId: string; unreadCount: number }[]>> {
    try {
      return await (await makeRequest("/api/chat/unread")).json();
    } catch {
      return { success: false, error: "Failed to load unread messages." };
    }
  },

  getSession: async (threadId: string): Promise<ApiResponse<ChatThread>> => {
    try {
      const response = await makeRequest(`/api/chat/sessions/${threadId}`);
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to load conversation",
      };
    }
  },

  connectDealer: async (
    listingId: string,
    text?: string
  ): Promise<
    ApiResponse<{
      threadId: string;
      dealerThreadId?: string;
      listingId: string;
      dealer?: { name: string };
      reused?: boolean;
      message?: ChatMessage;
    }>
  > => {
    try {
      const response = await makeRequest("/api/chat/connect-dealer", {
        method: "POST",
        body: JSON.stringify({ listing_id: listingId, text }),
      });
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to connect with dealer",
      };
    }
  },

  sendDirectMessage: async (
    threadId: string,
    text: string,
    messageId = randomUUID(),
    attachment?: ChatAttachment
  ): Promise<ApiResponse<ChatMessage>> => {
    try {
      const response = await makeRequest(`/api/chat/sessions/${threadId}/direct-messages`, {
        method: "POST",
        body: JSON.stringify({
          text,
          type: attachment?.type || "text",
          media_url: attachment?.media_url,
          message_id: messageId,
        }),
      });
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to send message",
      };
    }
  },

  markRead: async (threadId: string, upTo?: string): Promise<ApiResponse<any>> => {
    try {
      const response = await makeRequest(`/api/chat/sessions/${threadId}/read`, {
        method: "POST",
        body: JSON.stringify({ upTo }),
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to mark read" };
    }
  },
};
