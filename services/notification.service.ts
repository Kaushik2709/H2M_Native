import { authService } from "./auth.service";
import type { ApiResponse, NotificationItem } from "../types";

export type { NotificationItem as Notification, ApiResponse };

const makeRequest = async (
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> => {
  return authService.makeAuthenticatedRequest(endpoint, options);
};

const changeListeners = new Set<() => void>();

export const notificationService = {
  subscribeToChanges(listener: () => void) {
    changeListeners.add(listener);
    return () => { changeListeners.delete(listener); };
  },
  getNotifications: async (
    page = 1,
    limit = 30
  ): Promise<ApiResponse<NotificationItem[]>> => {
    try {
      const response = await makeRequest(`/api/notifications?page=${page}&limit=${limit}`);
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch notifications",
      };
    }
  },

  getUnreadCount: async (): Promise<ApiResponse<{ count: number }>> => {
    try {
      const response = await makeRequest("/api/notifications/unread-count");
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch unread count",
      };
    }
  },

  markAsRead: async (id: string): Promise<ApiResponse<void>> => {
    try {
      const response = await makeRequest(`/api/notifications/${id}/read`, {
        method: "PUT",
      });
      const result: ApiResponse<void> = await response.json();
      if (response.ok && result.success) changeListeners.forEach((listener) => listener());
      return result;
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to mark notification as read",
      };
    }
  },

  markAllAsRead: async (): Promise<ApiResponse<void>> => {
    try {
      const response = await makeRequest("/api/notifications/read-all", {
        method: "PUT",
      });
      const result: ApiResponse<void> = await response.json();
      if (response.ok && result.success) changeListeners.forEach((listener) => listener());
      return result;
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to mark all as read",
      };
    }
  },

  deleteNotification: async (id: string): Promise<ApiResponse<void>> => {
    try {
      const response = await makeRequest(`/api/notifications/${id}`, {
        method: "DELETE",
      });
      const result: ApiResponse<void> = await response.json();
      if (response.ok && result.success) changeListeners.forEach((listener) => listener());
      return result;
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to delete notification",
      };
    }
  },
};
