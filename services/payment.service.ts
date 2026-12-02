import { API_BASE } from "@/config/api";
import type { ApiResponse } from "@/types";

export interface PaymentConfig {
  enabled: boolean;
  provider: "razorpay" | null;
  bookingDeposits: "off" | "demo" | "live";
}

export const paymentService = {
  async getConfig(): Promise<ApiResponse<PaymentConfig>> {
    try {
      const response = await fetch(`${API_BASE}/api/payments/config`);
      return await response.json();
    } catch {
      return { success: false, error: "Payment availability could not be checked." };
    }
  },
};
