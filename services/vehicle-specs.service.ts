import { API_BASE } from "../config/api";
import { authService } from "./auth.service";
import type { ApiResponse, VehicleSpec } from "../types";

export type { VehicleSpec, ApiResponse };

const makeRequest = async (
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> => {
  return authService.makeAuthenticatedRequest(endpoint, options);
};

export const vehicleSpecsService = {
  searchSpecs: async (
    query: string,
    limit = 10
  ): Promise<ApiResponse<VehicleSpec[]>> => {
    try {
      const response = await fetch(
        `${API_BASE}/api/vehicle-specs/search?q=${encodeURIComponent(query)}&limit=${limit}`
      );
      return await response.json();
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to search specifications",
      };
    }
  },

  getBrands: async (vehicleType?: string): Promise<ApiResponse<string[]>> => {
    try {
      const url = vehicleType
        ? `${API_BASE}/api/vehicle-specs/brands?vehicleType=${encodeURIComponent(vehicleType)}`
        : `${API_BASE}/api/vehicle-specs/brands`;
      const response = await fetch(url);
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch brands" };
    }
  },

  getModels: async (
    brand: string,
    vehicleType?: string
  ): Promise<ApiResponse<string[]>> => {
    try {
      const params = new URLSearchParams({ brand });
      if (vehicleType) params.append("vehicleType", vehicleType);
      const response = await fetch(`${API_BASE}/api/vehicle-specs/models?${params.toString()}`);
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch models" };
    }
  },

  getFuelTypes: async (): Promise<
    ApiResponse<Array<{ value: string; label: string }>>
  > => {
    try {
      const response = await fetch(`${API_BASE}/api/vehicle-specs/fuel-types`);
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch fuel types" };
    }
  },

  getTransmissions: async (): Promise<
    ApiResponse<Array<{ value: string; label: string }>>
  > => {
    try {
      const response = await fetch(`${API_BASE}/api/vehicle-specs/transmissions`);
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch transmissions" };
    }
  },

  getBodyTypes: async (
    vehicleType?: "car" | "bike"
  ): Promise<ApiResponse<Array<{ value: string; label: string }>>> => {
    try {
      const url = vehicleType
        ? `${API_BASE}/api/vehicle-specs/body-types?vehicleType=${vehicleType}`
        : `${API_BASE}/api/vehicle-specs/body-types`;
      const response = await fetch(url);
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch body types" };
    }
  },

  getSpecificationById: async (id: string): Promise<ApiResponse<VehicleSpec>> => {
    try {
      const response = await fetch(`${API_BASE}/api/vehicle-specs/${id}`);
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch specification" };
    }
  },

  recognizeVehicle: async (vehicleData: {
    brand: string;
    model: string;
    variant?: string;
    year: number;
    vehicleType: string;
    fuelType?: string;
    transmission?: string;
  }): Promise<ApiResponse<{ isNewVehicle: boolean; specification: VehicleSpec }>> => {
    try {
      const response = await makeRequest("/api/vehicle-specs/recognize", {
        method: "POST",
        body: JSON.stringify(vehicleData),
      });

      if (response.status === 401 || response.status === 403) {
        return {
          success: false,
          error: "Session expired or sign-in required. Please log in again to use AI features.",
        };
      }

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return {
          success: false,
          error: data?.error || "Failed to recognize vehicle",
        };
      }
      return data;
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to recognize vehicle",
      };
    }
  },
};
