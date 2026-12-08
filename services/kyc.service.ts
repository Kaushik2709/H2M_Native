import { Platform } from "react-native";
import { authService } from "./auth.service";
import type { ApiResponse, UserKycStatus } from "../types";

export type { UserKycStatus, ApiResponse };

const appendImageFile = async (
  formData: FormData,
  field: string,
  uri: string,
  fallbackName: string
) => {
  if (Platform.OS === "web") {
    const res = await fetch(uri);
    const blob = await res.blob();
    formData.append(
      field,
      new File([blob], fallbackName, { type: blob.type || "image/jpeg" })
    );
  } else {
    const filename = uri.split("/").pop() || fallbackName;
    const match = /\.(\w+)$/.exec(filename);
    formData.append(field, {
      uri: Platform.OS === "android" ? uri : uri.replace("file://", ""),
      name: filename,
      type: match ? `image/${match[1]}` : "image/jpeg",
    } as any);
  }
};

export interface DealerVerificationProfile {
  id: string;
  dealershipName?: string;
  gstNumber?: string | null;
  licenseNumber?: string | null;
  status?: string;
  verification?: { status: UserKycStatus["status"]; rejectionReason?: string | null; submittedAt?: string; reviewedAt?: string };
}

export function dealerVerificationStatus(dealer?: DealerVerificationProfile | null): UserKycStatus["status"] | undefined {
  if (!dealer) return undefined;
  if (dealer.verification?.status) return dealer.verification.status;
  if (dealer.status === "verified" || dealer.status === "rejected") return dealer.status;
  return "not_submitted";
}

export const kycService = {
  getUserKycStatus: async (): Promise<ApiResponse<UserKycStatus>> => {
    try {
      const response = await authService.makeAuthenticatedRequest("/api/kyc/status");
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch KYC status",
      };
    }
  },

  submitAadhaar: async (
    frontUri: string,
    backUri: string
  ): Promise<ApiResponse<{ status: string; submittedAt: string }>> => {
    try {
      const formData = new FormData();
      await appendImageFile(formData, "aadhaarFront", frontUri, "aadhaar-front.jpg");
      await appendImageFile(formData, "aadhaarBack", backUri, "aadhaar-back.jpg");

      const response = await authService.makeAuthenticatedRequest("/api/kyc/aadhaar", {
        method: "POST",
        body: formData,
      });
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to submit Aadhaar KYC",
      };
    }
  },

  getDealerMe: async (): Promise<ApiResponse<DealerVerificationProfile>> => {
    try {
      const response = await authService.makeAuthenticatedRequest("/api/dealers/me");
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to load dealer profile",
      };
    }
  },

  submitDealerTradeVerification: async (payload: {
    gstNumber: string;
    licenseNumber: string;
    dealershipName?: string;
  }): Promise<ApiResponse<any>> => {
    try {
      const response = await authService.makeAuthenticatedRequest(
        "/api/dealers/me/trade-verification",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to submit dealer verification",
      };
    }
  },
};
