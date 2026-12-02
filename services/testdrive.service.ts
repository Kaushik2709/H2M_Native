import { authService } from "./auth.service";
import type { ApiResponse, TestDrive, TestDriveStatus } from "../types";

export type { TestDrive, ApiResponse };

const makeRequest = async (
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> => {
  return authService.makeAuthenticatedRequest(endpoint, options);
};

export const testDriveService = {
  /**
   * Get current user's scheduled test drives (GET /api/test-drives/user)
   */
  getMyTestDrives: async (): Promise<ApiResponse<TestDrive[]>> => {
    try {
      const response = await makeRequest("/api/test-drives/user");
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch test drives",
      };
    }
  },

  /**
   * Get dealer's test drive requests (GET /api/test-drives/dealer)
   */
  getDealerTestDrives: async (): Promise<ApiResponse<TestDrive[]>> => {
    try {
      const response = await makeRequest("/api/test-drives/dealer");
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch dealer test drives",
      };
    }
  },

  /**
   * Get available time slots for a dealer on a YYYY-MM-DD date
   */
  getAvailableSlots: async (
    dealerId: string,
    date: string
  ): Promise<ApiResponse<string[]>> => {
    try {
      const response = await makeRequest(`/api/test-drives/slots/${dealerId}/${date}`);
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch available slots",
      };
    }
  },

  /**
   * Book a test drive (POST /api/test-drives)
   */
  bookTestDrive: async (testDriveData: {
    vehicleId: string;
    scheduledDate: string; // YYYY-MM-DD
    scheduledTime: string; // HH:MM
    userNotes?: string;
  }): Promise<ApiResponse<TestDrive>> => {
    try {
      const response = await makeRequest("/api/test-drives", {
        method: "POST",
        body: JSON.stringify(testDriveData),
      });
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to book test drive",
      };
    }
  },

  /**
   * Update test drive status (PUT /api/test-drives/:id/status)
   */
  updateStatus: async (
    id: string,
    status: TestDriveStatus,
    dealerNotes?: string
  ): Promise<ApiResponse<TestDrive>> => {
    try {
      const response = await makeRequest(`/api/test-drives/${id}/status`, {
        method: "PUT",
        body: JSON.stringify({ status, dealerNotes }),
      });
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to update test drive status",
      };
    }
  },
};
