import { API_BASE } from "../config/api";
import { authService } from "./auth.service";
import type { ApiResponse, ExpertReview, VehicleReview } from "../types";

export type { VehicleReview as Review, ExpertReview, ApiResponse };

const makeRequest = async (
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> => {
  return authService.makeAuthenticatedRequest(endpoint, options);
};

const normalizeReview = (raw: any): VehicleReview => {
  const ratingNumber = Number(
    raw?.overallRating ?? raw?.overall_rating ?? raw?.rating ?? 0
  );

  return {
    id: String(raw?.id ?? ""),
    vehicleId: String(raw?.vehicleId ?? raw?.vehicle_id ?? ""),
    userId: String(raw?.userId ?? raw?.user_id ?? ""),
    user: raw?.user
      ? {
          firstName: String(raw.user.firstName ?? raw.user.first_name ?? ""),
          lastName: String(raw.user.lastName ?? raw.user.last_name ?? ""),
          avatarUrl: (raw.user.avatarUrl ?? raw.user.avatar ?? raw.user.avatar_url) as
            | string
            | undefined,
        }
      : null,
    overallRating: Number.isFinite(ratingNumber)
      ? Math.max(0, Math.min(5, Math.round(ratingNumber)))
      : 0,
    performanceRating: raw?.performanceRating ?? raw?.performance_rating ?? null,
    comfortRating: raw?.comfortRating ?? raw?.comfort_rating ?? null,
    fuelEfficiencyRating: raw?.fuelEfficiencyRating ?? raw?.fuel_efficiency ?? null,
    valueForMoneyRating: raw?.valueForMoneyRating ?? raw?.value_for_money ?? null,
    maintenanceRating: raw?.maintenanceRating ?? raw?.maintenance_rating ?? null,
    title: (raw?.title as string | undefined) ?? null,
    reviewText: String(raw?.reviewText ?? raw?.review_text ?? raw?.content ?? ""),
    pros: Array.isArray(raw?.pros) ? raw.pros : undefined,
    cons: Array.isArray(raw?.cons) ? raw.cons : undefined,
    isVerifiedPurchase: Boolean(raw?.isVerifiedPurchase ?? raw?.is_verified_purchase),
    helpfulCount: Number(raw?.helpfulCount ?? raw?.helpful_count ?? 0) || 0,
    createdAt: String(raw?.createdAt ?? raw?.created_at ?? new Date().toISOString()),
  };
};

const normalizeExpertReview = (raw: any): ExpertReview | null => {
  if (!raw || typeof raw !== "object") return null;
  return {
    id: String(raw.id ?? ""),
    vehicleId: String(raw.vehicleId ?? raw.vehicle_id ?? ""),
    overallRating: Number(raw.overallRating ?? raw.overall_rating ?? 0),
    designRating: raw.designRating ?? raw.design_rating ?? null,
    performanceRating: raw.performanceRating ?? raw.performance_rating ?? null,
    comfortRating: raw.comfortRating ?? raw.comfort_rating ?? null,
    featuresRating: raw.featuresRating ?? raw.features_rating ?? null,
    safetyRating: raw.safetyRating ?? raw.safety_rating ?? null,
    valueRating: raw.valueRating ?? raw.value_rating ?? null,
    title: String(raw.title ?? "Expert Review"),
    summary: String(raw.summary ?? ""),
    fullReview: String(raw.fullReview ?? raw.full_review ?? ""),
    pros: Array.isArray(raw.pros) ? raw.pros : undefined,
    cons: Array.isArray(raw.cons) ? raw.cons : undefined,
    verdict: raw.verdict ?? null,
    idealBuyer: raw.idealBuyer ?? raw.ideal_buyer ?? null,
    reviewer: raw.reviewer ?? null,
  };
};

export const reviewService = {
  /**
   * Get customer reviews for a vehicle (GET /api/reviews/vehicles/:vehicleId)
   */
  getVehicleReviews: async (
    vehicleId: string,
    page = 1,
    limit = 20
  ): Promise<ApiResponse<VehicleReview[]>> => {
    try {
      const response = await fetch(
        `${API_BASE}/api/reviews/vehicles/${vehicleId}?page=${page}&limit=${limit}`
      );
      const data = await response.json();
      const rawItems = Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.data?.items)
          ? data.data.items
          : [];
      return {
        ...data,
        data: rawItems.map(normalizeReview),
      };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch vehicle reviews",
      };
    }
  },

  /**
   * Get expert review for a vehicle (GET /api/reviews/expert/:vehicleId)
   */
  getExpertReview: async (vehicleId: string): Promise<ApiResponse<ExpertReview | null>> => {
    try {
      const response = await fetch(`${API_BASE}/api/reviews/expert/${vehicleId}`);
      const data = await response.json();
      if (!response.ok || !data?.success) {
        return { success: false, error: data?.error || "No expert review available" };
      }
      return {
        ...data,
        data: normalizeExpertReview(data.data),
      };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch expert review",
      };
    }
  },

  /**
   * Create a customer review (POST /api/reviews/vehicles)
   */
  createReview: async (reviewData: {
    vehicleId: string;
    overallRating: number;
    reviewText: string;
    title?: string;
    pros?: string[];
    cons?: string[];
    performanceRating?: number;
    comfortRating?: number;
    valueForMoneyRating?: number;
    fuelEfficiencyRating?: number;
    maintenanceRating?: number;
    ownershipMonths?: number;
    kmsDuringOwnership?: number;
    transactionId?: string;
    usageType?: string;
  }): Promise<ApiResponse<{ id: string; vehicleId: string; message?: string }>> => {
    try {
      const response = await makeRequest("/api/reviews/vehicles", {
        method: "POST",
        body: JSON.stringify(reviewData),
      });
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to create review",
      };
    }
  },

  /**
   * Mark review as helpful (POST /api/reviews/:reviewId/helpful)
   */
  markAsHelpful: async (reviewId: string): Promise<ApiResponse<void>> => {
    try {
      const response = await fetch(`${API_BASE}/api/reviews/${reviewId}/helpful`, {
        method: "POST",
      });
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to mark review as helpful",
      };
    }
  },
};
