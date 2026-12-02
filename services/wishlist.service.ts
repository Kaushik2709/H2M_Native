import { authService } from "./auth.service";
import type { ApiResponse, Vehicle, WishlistItem } from "../types";

export type { WishlistItem, ApiResponse };

const makeRequest = async (
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> => {
  return authService.makeAuthenticatedRequest(endpoint, options);
};

const normalizeWishlistVehicle = (raw: any): Vehicle | null => {
  if (!raw) return null;
  return {
    id: String(raw.id),
    title: String(raw.title || `${raw.brand || ""} ${raw.model || ""}`.trim()),
    brand: String(raw.brand || ""),
    model: String(raw.model || ""),
    year: Number(raw.year || 0),
    vehicleType: String(raw.vehicle_type ?? raw.vehicleType ?? "car"),
    fuelType: String(raw.fuel_type ?? raw.fuelType ?? ""),
    transmission: String(raw.transmission ?? ""),
    kilometersDriven: raw.kilometers_driven ?? raw.kilometersDriven ?? null,
    price: typeof raw.price === "string" ? parseFloat(raw.price) : Number(raw.price || 0),
    city: String(raw.city || ""),
    state: raw.state ?? undefined,
    location: raw.location ?? raw.city ?? "",
    images: Array.isArray(raw.images) ? raw.images : [],
    isActive: raw.is_active ?? raw.isActive ?? true,
    saleStatus: raw.sale_status ?? raw.saleStatus ?? "available",
    createdAt: raw.created_at ?? raw.createdAt,
  };
};

const normalizeWishlistItem = (raw: any): WishlistItem => {
  const vehicleObj = normalizeWishlistVehicle(raw?.vehicles || raw?.vehicle);
  return {
    id: String(raw?.id || ""),
    vehicleId: String(raw?.vehicleId || raw?.vehicle_id || vehicleObj?.id || ""),
    createdAt: String(raw?.created_at || raw?.createdAt || new Date().toISOString()),
    vehicle: vehicleObj,
  };
};

export const wishlistService = {
  /**
   * Get user's wishlist (GET /api/wishlists)
   */
  getWishlist: async (page = 1, limit = 50): Promise<ApiResponse<WishlistItem[]>> => {
    try {
      const response = await makeRequest(`/api/wishlists?page=${page}&limit=${limit}`);
      const data = await response.json();
      if (data?.success && Array.isArray(data.data)) {
        return {
          ...data,
          data: data.data.map(normalizeWishlistItem),
        };
      }
      return data;
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch wishlist",
      };
    }
  },

  /**
   * Check whether a vehicle is wishlisted (GET /api/wishlists/check/:vehicleId)
   */
  checkWishlist: async (
    vehicleId: string
  ): Promise<ApiResponse<{ isInWishlist: boolean }>> => {
    try {
      const response = await makeRequest(`/api/wishlists/check/${vehicleId}`);
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to check wishlist",
      };
    }
  },

  /**
   * Add vehicle to wishlist (POST /api/wishlists/:vehicleId)
   */
  addToWishlist: async (vehicleId: string): Promise<ApiResponse<WishlistItem>> => {
    try {
      const response = await makeRequest(`/api/wishlists/${vehicleId}`, {
        method: "POST",
      });
      const data = await response.json();
      if (data?.success && data.data) {
        return { ...data, data: normalizeWishlistItem(data.data) };
      }
      return data;
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to add to wishlist",
      };
    }
  },

  /**
   * Remove vehicle from wishlist (DELETE /api/wishlists/:vehicleId)
   */
  removeFromWishlist: async (vehicleId: string): Promise<ApiResponse<void>> => {
    try {
      const response = await makeRequest(`/api/wishlists/${vehicleId}`, {
        method: "DELETE",
      });
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to remove from wishlist",
      };
    }
  },
};
