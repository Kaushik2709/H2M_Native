import { Platform } from "react-native";
import { API_BASE } from "../config/api";
import { authService } from "./auth.service";
import { uploadChatFile } from "./chat-attachments.service";
import { hasVehicleSearchIntent } from "../utils/vehicle-search-intent";
import type {
  ApiResponse,
  Vehicle,
  VehicleListFilters,
  VehicleListResult,
  VehicleSpec,
} from "../types";

export type { Vehicle, VehicleListFilters, VehicleListResult, ApiResponse };

export type SaleHolder = { purchaseRequestId?: string; bookingId?: string; buyerName: string; kind: "approved_request" | "deposit" | "place_order" };
export type SaleChoice = { purchaseRequestId: string } | { soldTo: "other" };
export type SaleResult = { feeWaived?: boolean; feeAmount?: number; freeSelloutsRemaining?: number };

export interface CreateVehicleData {
  title: string;
  brand: string;
  model: string;
  variant?: string;
  year: number;
  vehicleType: "car" | "bike";
  fuelType: "petrol" | "diesel" | "electric" | "hybrid" | "cng";
  transmission: "manual" | "automatic" | "cvt";
  kilometersDriven?: number;
  price: number;
  negotiable?: boolean;
  location: string;
  city: string;
  state: string;
  description?: string;
  features?: Record<string, any>;
  saleType?: "direct" | "auction";
  serviceHistory?: Record<string, any>;
  insuranceDetails?: Record<string, any>;
  financingAvailable?: boolean;
  testDriveAvailable?: boolean;
  color?: string;
  bodyType?: string;
  numberOfOwners?: number;
  vehicleCondition?: "excellent" | "good" | "fair" | "needs_work";
  specId?: string;
  registrationNumber?: string;
  rcDocumentUrl?: string;
}

const makeRequest = async (
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> => {
  return authService.makeAuthenticatedRequest(endpoint, options);
};

export const vehicleService = {
  /**
   * Public catalog listing with filters aligned to backend catalogFiltersFromQuery
   */
  getVehicles: async (
    filters: VehicleListFilters = {},
    { checkRelevance = false, grouped = false } = {},
  ): Promise<ApiResponse<VehicleListResult>> => {
    try {
      const params = new URLSearchParams();
      if (filters.search) params.append("search", filters.search);
      if (filters.q) params.append("q", filters.q);
      if (filters.vehicleType) params.append("vehicleType", filters.vehicleType);
      if (filters.fuelType) params.append("fuelType", filters.fuelType);
      if (filters.transmission) params.append("transmission", filters.transmission);
      if (filters.brand !== undefined) params.append("brand", filters.brand);
      if (filters.model) params.append("model", filters.model);
      if (filters.bodyType) params.append("bodyType", filters.bodyType);
      if (filters.city !== undefined) params.append("city", filters.city);
      if (filters.city) params.append("strictCity", "true");
      if (typeof filters.minPrice === "number") params.append("minPrice", String(filters.minPrice));
      if (typeof filters.maxPrice === "number") params.append("maxPrice", String(filters.maxPrice));
      if (typeof filters.minYear === "number") params.append("minYear", String(filters.minYear));
      if (typeof filters.maxYear === "number") params.append("maxYear", String(filters.maxYear));
      if (typeof filters.maxKm === "number") params.append("maxKm", String(filters.maxKm));
      if (typeof filters.maxOwners === "number") params.append("maxOwners", String(filters.maxOwners));
      if (typeof filters.minSeats === "number") params.append("minSeats", String(filters.minSeats));
      if (filters.negotiable) params.append("negotiable", "true");
      if (filters.saleType) params.append("saleType", filters.saleType);
      if (filters.sortBy) params.append("sortBy", filters.sortBy);
      if (filters.page) params.append("page", String(filters.page));
      if (filters.limit) params.append("limit", String(filters.limit));

      const request = async (): Promise<ApiResponse<VehicleListResult>> => {
        const query = params.toString();
        const response = await fetch(`${API_BASE}/api/vehicles${grouped ? "/grouped" : ""}${query ? `?${query}` : ""}`);
        return response.json();
      };
      const result = await request();
      const data = result.data;
      const summary = data?.search;
      if (checkRelevance && filters.search && result.success && data && !hasVehicleSearchIntent(filters.search, data, filters)) {
        return {
          success: true,
          data: { ...data, items: [], total: 0, totalPages: 0, needsVehicleDetails: true },
        };
      }
      if (!filters.city || !result.success || !data || !summary?.relaxed?.includes("city")) return result;

      // Older deployments relax an explicit city. Re-page the bounded close
      // results using the API's own mismatch labels so city aliases still match.
      let rows = data.items;
      if (data.totalPages > 1) {
        params.set("page", "1");
        params.set("limit", "50");
        const first = await request();
        if (!first.success || !first.data) return { success: false, error: "Couldn’t load the selected city." };
        rows = first.data.items;
        for (let page = 2; page <= first.data.totalPages; page += 1) {
          params.set("page", String(page));
          const next = await request();
          if (!next.success || !next.data) return { success: false, error: "Couldn’t load the selected city." };
          rows = [...rows, ...next.data.items];
        }
      }
      const matches = rows.filter((item) => !item.missingKeys?.includes("city"));
      const partialTotal = matches.filter((item) => item.match === "partial").length;
      const { page, limit } = data;
      const totalPages = Math.ceil(matches.length / limit);
      return {
        ...result,
        pagination: result.pagination && { ...result.pagination, total: matches.length, totalPages },
        data: {
          ...data,
          items: matches.slice((page - 1) * limit, page * limit),
          total: matches.length,
          totalPages,
          search: {
            ...summary,
            exactTotal: matches.length - partialTotal,
            partialTotal,
            relaxed: [...new Set(matches.flatMap((item) => item.missingKeys ?? []))],
          },
        },
      };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch vehicles list",
      };
    }
  },

  async getLiveModels(brand: string, vehicleType: "car" | "bike"): Promise<ApiResponse<{ model: string; count: number }[]>> {
    const query = new URLSearchParams({ brand, vehicleType });
    try {
      const response = await fetch(`${API_BASE}/api/vehicles/models?${query}`);
      return await response.json();
    } catch {
      return { success: false, error: "The available models could not be loaded." };
    }
  },

  /**
   * Get vehicle by ID (uses optional auth so owners see extended fields)
   */
  getVehicleById: async (id: string): Promise<ApiResponse<Vehicle>> => {
    try {
      await authService.initialize();
      const token = authService.getToken();
      const response = await fetch(`${API_BASE}/api/vehicles/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch vehicle",
      };
    }
  },

  /**
   * Get AI/Catalog specification attached to vehicle
   */
  getVehicleSpecification: async (
    id: string
  ): Promise<
    ApiResponse<{
      specification: VehicleSpec | null;
      verified: boolean;
      status: "ready" | "pending" | "unavailable";
    }>
  > => {
    try {
      const response = await fetch(`${API_BASE}/api/vehicles/${id}/specification`);
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to load vehicle specification",
      };
    }
  },

  /**
   * Get comparable dealer offers for a vehicle
   */
  getVehicleOffers: async (id: string, buyerCity?: string, origin?: { latitude: number; longitude: number }): Promise<ApiResponse<Vehicle[]>> => {
    try {
      const query = new URLSearchParams();
      if (buyerCity) query.set("buyerCity", buyerCity);
      if (origin) {
        query.set("latitude", String(origin.latitude));
        query.set("longitude", String(origin.longitude));
      }
      const response = await fetch(`${API_BASE}/api/vehicles/${id}/offers?${query}`);
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch offers",
      };
    }
  },

  /**
   * Get current user's vehicles (including drafts & pending approval)
   */
  getMyVehicles: async (includeInactive = false): Promise<ApiResponse<Vehicle[]>> => {
    try {
      if (!authService.getToken()) {
        await authService.initialize();
      }
      const query = includeInactive ? "?includeInactive=true" : "";
      const response = await makeRequest(`/api/vehicles/my${query}`);
      if (response.status === 401) {
        return {
          success: false,
          error: "Authentication required. Please sign in to view your vehicles.",
        };
      }
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return {
          success: false,
          error: data?.error || `Failed to fetch vehicles (${response.status})`,
        };
      }
      return data;
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch your vehicles",
      };
    }
  },

  /**
   * Submit draft/rejected listing for approval (POST /api/vehicles/:id/submit)
   */
  submitVehicle: async (id: string): Promise<ApiResponse<Vehicle>> => {
    try {
      const response = await makeRequest(`/api/vehicles/${id}/submit`, {
        method: "POST",
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to submit listing" };
    }
  },

  /**
   * Withdraw live/pending listing back to draft (POST /api/vehicles/:id/withdraw)
   */
  withdrawVehicle: async (id: string): Promise<ApiResponse<Vehicle>> => {
    try {
      const response = await makeRequest(`/api/vehicles/${id}/withdraw`, {
        method: "POST",
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to withdraw listing" };
    }
  },

  /**
   * Update listing fields (PUT /api/vehicles/:id)
   */
  updateVehicle: async (
    id: string,
    updates: Partial<CreateVehicleData>
  ): Promise<ApiResponse<Vehicle>> => {
    try {
      const response = await makeRequest(`/api/vehicles/${id}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to update listing" };
    }
  },

  async markSold(id: string, salePrice: number, choice?: SaleChoice): Promise<ApiResponse<SaleResult> & { holders?: SaleHolder[] }> {
    try {
      const response = await makeRequest(`/api/vehicles/${id}/mark-sold`, {
        method: "POST",
        body: JSON.stringify({ salePrice, ...choice }),
      });
      return await response.json();
    } catch {
      return { success: false, error: "Could not record the sale." };
    }
  },

  /**
   * Soft-delist one of current user's vehicles (DELETE /api/vehicles/:id)
   */
  deleteVehicle: async (id: string): Promise<ApiResponse<void>> => {
    try {
      if (!id) return { success: false, error: "Vehicle ID is required" };
      const response = await makeRequest(`/api/vehicles/${id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return {
          success: false,
          error: data?.error || `Failed to delete vehicle (${response.status})`,
        };
      }
      return data;
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to delete vehicle" };
    }
  },

  async uploadRegistrationDocument(asset: {
    uri: string;
    fileName?: string | null;
    mimeType?: string;
  }): Promise<ApiResponse<{ url: string }>> {
    return uploadChatFile({
      uri: asset.uri,
      name: asset.fileName || "registration.jpg",
      mimeType: asset.mimeType || "image/jpeg",
    }, "document");
  },

  /**
   * Create a new vehicle listing with images (POST /api/vehicles)
   */
  createVehicle: async (
    vehicleData: CreateVehicleData,
    images: string[]
  ): Promise<ApiResponse<Vehicle>> => {
    try {
      if (!authService.getToken()) {
        await authService.initialize();
      }
      const token = authService.getToken();
      if (!token) {
        return { success: false, error: "Authentication required" };
      }

      const formData = new FormData();
      formData.append("title", vehicleData.title);
      formData.append("brand", vehicleData.brand);
      formData.append("model", vehicleData.model);
      if (vehicleData.variant) formData.append("variant", vehicleData.variant);
      formData.append("year", vehicleData.year.toString());
      formData.append("vehicleType", vehicleData.vehicleType);
      formData.append("fuelType", vehicleData.fuelType);
      formData.append("transmission", vehicleData.transmission);
      if (typeof vehicleData.kilometersDriven === "number") {
        formData.append("kilometersDriven", vehicleData.kilometersDriven.toString());
      }
      formData.append("price", vehicleData.price.toString());
      formData.append("negotiable", String(vehicleData.negotiable ?? true));
      formData.append("location", vehicleData.location);
      formData.append("city", vehicleData.city);
      formData.append("state", vehicleData.state || "India");
      if (vehicleData.description) formData.append("description", vehicleData.description);
      if (vehicleData.saleType) formData.append("saleType", vehicleData.saleType);
      if (vehicleData.color) formData.append("color", vehicleData.color);
      if (vehicleData.bodyType) formData.append("bodyType", vehicleData.bodyType);
      if (typeof vehicleData.numberOfOwners === "number") {
        formData.append("numberOfOwners", String(vehicleData.numberOfOwners));
      }
      if (vehicleData.vehicleCondition) {
        formData.append("vehicleCondition", vehicleData.vehicleCondition);
      }
      if (vehicleData.specId) formData.append("specId", vehicleData.specId);
      if (vehicleData.registrationNumber) formData.append("registrationNumber", vehicleData.registrationNumber);
      if (vehicleData.rcDocumentUrl) formData.append("rcDocumentUrl", vehicleData.rcDocumentUrl);
      if (vehicleData.financingAvailable !== undefined) {
        formData.append("financingAvailable", String(vehicleData.financingAvailable));
      }
      if (vehicleData.testDriveAvailable !== undefined) {
        formData.append("testDriveAvailable", String(vehicleData.testDriveAvailable));
      }
      if (vehicleData.features) {
        formData.append("features", JSON.stringify(vehicleData.features));
      }
      if (vehicleData.serviceHistory) {
        formData.append("serviceHistory", JSON.stringify(vehicleData.serviceHistory));
      }
      if (vehicleData.insuranceDetails) {
        formData.append("insuranceDetails", JSON.stringify(vehicleData.insuranceDetails));
      }

      if (Platform.OS === "web") {
        for (let i = 0; i < images.length; i++) {
          const imageUri = images[i];
          try {
            const uriAsAny = imageUri as any;
            if (uriAsAny instanceof File || uriAsAny instanceof Blob) {
              formData.append("images", uriAsAny);
              continue;
            }
            const response = await fetch(imageUri);
            if (!response.ok) continue;
            const blob = await response.blob();
            const filename = imageUri.startsWith("data:")
              ? `image_${i}.jpg`
              : imageUri.split("/").pop() || `image_${i}.jpg`;
            const file = new File([blob], filename, { type: blob.type || "image/jpeg" });
            formData.append("images", file);
          } catch {
            // Skip unreadable image
          }
        }
      } else {
        images.forEach((imageUri, index) => {
          const filename = imageUri.split("/").pop() || `image_${index}.jpg`;
          const match = /\.(\w+)$/.exec(filename);
          const type = match ? `image/${match[1]}` : "image/jpeg";
          formData.append("images", {
            uri: Platform.OS === "android" ? imageUri : imageUri.replace("file://", ""),
            name: filename,
            type,
          } as any);
        });
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);
      try {
        const response = await makeRequest("/api/vehicles", {
          method: "POST",
          body: formData,
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          return {
            success: false,
            error: data?.error || data?.message || "Failed to create vehicle listing",
          };
        }
        return data;
      } catch (error: any) {
        clearTimeout(timeoutId);
        if (error?.name === "AbortError") {
          return { success: false, error: "Request timeout. Please try again." };
        }
        throw error;
      }
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to create vehicle listing.",
      };
    }
  },
};
