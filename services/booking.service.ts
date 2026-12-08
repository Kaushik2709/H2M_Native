import { authService } from "./auth.service";
import { vehicleService } from "./vehicle.service";
import type { ApiResponse, Booking, BookingType } from "../types";

export type { Booking, ApiResponse };

const makeRequest = async (
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> => {
  return authService.makeAuthenticatedRequest(endpoint, options);
};

async function withListingPhotos(result: ApiResponse<Booking[]>): Promise<ApiResponse<Booking[]>> {
  if (!result.success || !Array.isArray(result.data)) return result;

  // Older booking responses omit images from the vehicle summary.
  const photosByVehicle = new Map<string, ReturnType<typeof vehicleService.getVehicleById>>();
  const data = await Promise.all(result.data.map(async (booking) => {
    if (!booking.vehicleId || Array.isArray(booking.vehicle?.images)) return booking;

    let listing = photosByVehicle.get(booking.vehicleId);
    if (!listing) {
      listing = vehicleService.getVehicleById(booking.vehicleId);
      photosByVehicle.set(booking.vehicleId, listing);
    }
    const response = await listing;
    if (!response.success || !response.data?.images?.length) return booking;
    return {
      ...booking,
      vehicle: { ...(booking.vehicle ?? response.data), images: response.data.images },
    };
  }));
  return { ...result, data };
}

export const bookingService = {
  /**
   * Get current user's bookings (GET /api/bookings/user)
   */
  getMyBookings: async (): Promise<ApiResponse<Booking[]>> => {
    try {
      const response = await makeRequest("/api/bookings/user");
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        return {
          success: false,
          error: data?.error || "Failed to fetch bookings",
        };
      }
      return await withListingPhotos(data);
    } catch (error: any) {
      return {
        success: false,
        error: error?.message || "Failed to fetch bookings",
      };
    }
  },

  /**
   * Get dealer's incoming bookings (GET /api/bookings/dealer)
   */
  getDealerBookings: async (): Promise<ApiResponse<Booking[]>> => {
    try {
      const response = await makeRequest("/api/bookings/dealer");
      return await withListingPhotos(await response.json());
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch dealer bookings" };
    }
  },

  /**
   * Get booking wallet balance (GET /api/bookings/wallet)
   */
  getWalletBalance: async (): Promise<
    ApiResponse<{ availablePaise: number; availableRupees: number }>
  > => {
    try {
      const response = await makeRequest("/api/bookings/wallet");
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch wallet" };
    }
  },

  /**
   * Create a booking (POST /api/bookings)
   */
  createBooking: async (bookingData: {
    vehicleId: string;
    bookingType?: BookingType;
    depositAmount?: number;
    feeAmount?: number;
  }): Promise<ApiResponse<Booking>> => {
    try {
      const response = await makeRequest("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          vehicleId: bookingData.vehicleId,
          bookingType: bookingData.bookingType === "lock-in" ? "book" : bookingData.bookingType || "book",
          depositAmount: bookingData.depositAmount,
          feeAmount: bookingData.feeAmount,
        }),
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to create booking" };
    }
  },

  /**
   * Cancel a booking (PATCH /api/bookings/:id/cancel)
   */
  cancelBooking: async (id: string): Promise<ApiResponse<Booking>> => {
    try {
      const response = await makeRequest(`/api/bookings/${id}/cancel`, {
        method: "PATCH",
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to cancel booking" };
    }
  },

  async convertBooking(id: string, salePrice: number): Promise<ApiResponse<Booking>> {
    try {
      const response = await makeRequest(`/api/bookings/${id}/convert`, { method: "PATCH", body: JSON.stringify({ salePrice }) });
      return await response.json();
    } catch {
      return { success: false, error: "Could not record the sale." };
    }
  },

  /**
   * Request refund for a booking (POST /api/bookings/:id/refund)
   */
  refundBooking: async (id: string): Promise<ApiResponse<Booking>> => {
    try {
      const response = await makeRequest(`/api/bookings/${id}/refund`, {
        method: "POST",
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to request refund" };
    }
  },
};
