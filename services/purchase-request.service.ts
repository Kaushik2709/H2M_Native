import {requestRoute} from "./route-request";
import { authService } from "./auth.service";
import type { ApiResponse, PurchaseRequest } from "../types";

export type { PurchaseRequest, ApiResponse };

const makeRequest = async (
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> => {
  return authService.makeAuthenticatedRequest(endpoint, options);
};

export const purchaseRequestService = {
  getForVehicle: (id: string) =>
    requestRoute<PurchaseRequest | null>({
      path: `/api/purchase-requests/vehicle/${encodeURIComponent(id)}`,
    }),
  requestRcTransfer: (id: string) =>
    requestRoute<PurchaseRequest>({
      path: `/api/purchase-requests/${encodeURIComponent(id)}/rc-transfer`,
      method: "POST",
    }),

  createRequest: async (payload: {
    vehicleId: string;
    offeredPrice: number;
    rcTransfer?:boolean;
    message?: string;
  }): Promise<ApiResponse<PurchaseRequest>> => {
    try {
      const response = await makeRequest("/api/purchase-requests", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to submit purchase offer",
      };
    }
  },

  getBuyerRequests: async (): Promise<ApiResponse<PurchaseRequest[]>> => {
    try {
      const response = await makeRequest("/api/purchase-requests/buyer");
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch purchase requests",
      };
    }
  },

  getDealerRequests: async (): Promise<ApiResponse<PurchaseRequest[]>> => {
    try {
      const response = await makeRequest("/api/purchase-requests/dealer");
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch dealer purchase requests",
      };
    }
  },

  approveRequest: async (
    id: string,
    dealerNotes?: string
  ): Promise<ApiResponse<PurchaseRequest>> => {
    try {
      const response = await makeRequest(`/api/purchase-requests/${id}/approve`, {
        method: "PUT",
        body: JSON.stringify({ dealerNotes }),
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to approve request" };
    }
  },

  rejectRequest: async (
    id: string,
    reason?: string
  ): Promise<ApiResponse<PurchaseRequest>> => {
    try {
      const response = await makeRequest(`/api/purchase-requests/${id}/reject`, {
        method: "PUT",
        body: JSON.stringify({ reason }),
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to reject request" };
    }
  },

  cancelRequest: async (
    id: string,
    reason?: string
  ): Promise<ApiResponse<PurchaseRequest>> => {
    try {
      const response = await makeRequest(`/api/purchase-requests/${id}/cancel`, {
        method: "PUT",
        body: JSON.stringify({ reason }),
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to cancel request" };
    }
  },
};
