import { API_BASE } from "../config/api";
import { authService } from "./auth.service";
import type { ApiResponse, Auction, Bid } from "../types";

export type { Auction, Bid, ApiResponse };

const makeRequest = async (
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> => {
  return authService.makeAuthenticatedRequest(endpoint, options);
};

const toNum = (val: any, fallback = 0): number => {
  if (val === null || val === undefined) return fallback;
  const n = typeof val === "string" ? parseFloat(val) : Number(val);
  return Number.isFinite(n) ? n : fallback;
};

export const normalizeAuction = (raw: any): Auction => {
  const v = raw?.vehicle || raw?.vehicles;
  return {
    id: String(raw?.id ?? ""),
    vehicleId: String(raw?.vehicleId ?? raw?.vehicle_id ?? v?.id ?? ""),
    vehicle: v
      ? {
          id: String(v.id ?? ""),
          title: String(v.title ?? `${v.brand || ""} ${v.model || ""}`.trim()),
          brand: String(v.brand ?? ""),
          model: String(v.model ?? ""),
          year: Number(v.year ?? 0),
          city: String(v.city ?? ""),
          vehicleType: String(v.vehicleType ?? v.vehicle_type ?? "car"),
          fuelType: String(v.fuelType ?? v.fuel_type ?? ""),
          transmission: String(v.transmission ?? ""),
          kilometersDriven: v.kilometersDriven ?? v.kilometers_driven ?? null,
          price: toNum(v.price, 0),
          images: Array.isArray(v.images) ? v.images : [],
          description: v.description ?? null,
          features: v.features ?? undefined,
          registration: v.registration ?? undefined,
          viewsCount: v.viewsCount ?? v.views_count ?? 0,
        }
      : undefined,
    startingPrice: toNum(raw?.startingPrice ?? raw?.starting_price, 0),
    reservePrice:
      raw?.reservePrice !== undefined || raw?.reserve_price !== undefined
        ? toNum(raw?.reservePrice ?? raw?.reserve_price, 0)
        : null,
    buyNowPrice:
      raw?.buyNowPrice !== undefined || raw?.buy_now_price !== undefined
        ? toNum(raw?.buyNowPrice ?? raw?.buy_now_price, 0)
        : null,
    currentBid: toNum(raw?.currentBid ?? raw?.current_bid, 0),
    bidIncrement: toNum(raw?.bidIncrement ?? raw?.bid_increment, 1000),
    startTime: String(raw?.startTime ?? raw?.start_time ?? ""),
    endTime: String(raw?.endTime ?? raw?.end_time ?? ""),
    status: (raw?.status ?? "upcoming") as Auction["status"],
    auctionType: String(raw?.auctionType ?? raw?.auction_type ?? "open"),
    totalBids: Number(raw?.totalBids ?? raw?.total_bids ?? 0),
    watchersCount: Number(raw?.watchersCount ?? raw?.watchers_count ?? 0),
    winnerId: raw?.winnerId ?? raw?.winner_id ?? null,
    winner: raw?.winner ?? undefined,
    isDepositRequired: Boolean(raw?.isDepositRequired ?? raw?.is_deposit_required),
    depositAmount:
      raw?.depositAmount !== undefined || raw?.deposit_amount !== undefined
        ? toNum(raw?.depositAmount ?? raw?.deposit_amount, 0)
        : null,
    inspectionReport: raw?.inspectionReport ?? raw?.inspection_report ?? null,
    createdAt: String(raw?.createdAt ?? raw?.created_at ?? ""),
    updatedAt: String(raw?.updatedAt ?? raw?.updated_at ?? ""),
  };
};

export const normalizeBid = (raw: any): Bid => {
  const b = raw?.bidder ?? raw?.users;
  return {
    id: String(raw?.id ?? ""),
    auctionId: String(raw?.auctionId ?? raw?.auction_id ?? ""),
    bidderId: String(raw?.bidderId ?? raw?.bidder_id ?? ""),
    bidder: b
      ? {
          id: String(b.id ?? ""),
          email: b.email,
          firstName: b.firstName ?? b.first_name ?? null,
          lastName: b.lastName ?? b.last_name ?? null,
          userType: b.userType ?? b.user_type,
        }
      : undefined,
    amount: toNum(raw?.amount, 0),
    isWinning: Boolean(raw?.isWinning ?? raw?.is_winning),
    createdAt: String(raw?.createdAt ?? raw?.created_at ?? new Date().toISOString()),
  };
};

export const auctionService = {
  getAuctions: async (filters?: {
    status?: string;
    auctionType?: string;
    minPrice?: number;
    maxPrice?: number;
    brand?: string;
    vehicleType?: string;
    sortBy?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse<Auction[]>> => {
    try {
      const params = new URLSearchParams();
      if (filters) {
        Object.entries(filters).forEach(([key, value]) => {
          if (value !== undefined && value !== null && value !== "") {
            params.append(key, String(value));
          }
        });
      }
      const query = params.toString();
      const response = await fetch(`${API_BASE}/api/auctions${query ? `?${query}` : ""}`);
      const data = await response.json();
      if (data?.success && Array.isArray(data.data)) {
        return { ...data, data: data.data.map(normalizeAuction) };
      }
      return data;
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch auctions" };
    }
  },

  getLiveAuctions: async (): Promise<ApiResponse<Auction[]>> => {
    try {
      const response = await fetch(`${API_BASE}/api/auctions/db/live`);
      const data = await response.json();
      if (data?.success && Array.isArray(data.data)) {
        return { ...data, data: data.data.map(normalizeAuction) };
      }
      return data;
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch live auctions" };
    }
  },

  getAuction: async (id: string): Promise<ApiResponse<Auction>> => {
    try {
      const response = await fetch(`${API_BASE}/api/auctions/${id}`);
      const data = await response.json();
      if (data?.success && data.data) {
        return { ...data, data: normalizeAuction(data.data) };
      }
      return data;
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch auction" };
    }
  },

  getBidHistory: async (
    auctionId: string,
    page = 1,
    limit = 50
  ): Promise<ApiResponse<Bid[]>> => {
    try {
      const response = await fetch(
        `${API_BASE}/api/auctions/${auctionId}/bids?page=${page}&limit=${limit}`
      );
      const data = await response.json();
      if (data?.success && Array.isArray(data.data)) {
        return { ...data, data: data.data.map(normalizeBid) };
      }
      return data;
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch bid history" };
    }
  },

  placeBid: async (
    auctionId: string,
    amount: number
  ): Promise<ApiResponse<{ bid: Bid; auction: Auction }>> => {
    try {
      const response = await makeRequest(`/api/auctions/${auctionId}/bid`, {
        method: "POST",
        body: JSON.stringify({ amount }),
      });
      const data = await response.json();
      if (data?.success && data.data) {
        return {
          ...data,
          data: {
            bid: normalizeBid(data.data.bid),
            auction: normalizeAuction(data.data.auction),
          },
        };
      }
      return data;
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to place bid" };
    }
  },

  placeDeposit: async (
    auctionId: string,
    paymentMethod: string,
    transactionId?: string
  ): Promise<ApiResponse<any>> => {
    try {
      const response = await makeRequest(`/api/auctions/${auctionId}/deposit`, {
        method: "POST",
        body: JSON.stringify({ paymentMethod, transactionId }),
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to place deposit" };
    }
  },

  buyNow: async (auctionId: string): Promise<ApiResponse<any>> => {
    try {
      const response = await makeRequest(`/api/auctions/${auctionId}/buy-now`, {
        method: "POST",
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to process buy now" };
    }
  },

  watchAuction: async (auctionId: string): Promise<ApiResponse<void>> => {
    try {
      const response = await makeRequest(`/api/auctions/${auctionId}/watch`, {
        method: "POST",
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to watch auction" };
    }
  },

  unwatchAuction: async (auctionId: string): Promise<ApiResponse<void>> => {
    try {
      const response = await makeRequest(`/api/auctions/${auctionId}/watch`, {
        method: "DELETE",
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to unwatch auction" };
    }
  },

  getMyBids: async (page = 1, limit = 50): Promise<ApiResponse<Bid[]>> => {
    try {
      const response = await makeRequest(`/api/auctions/my/bids?page=${page}&limit=${limit}`);
      const data = await response.json();
      if (data?.success && Array.isArray(data.data)) {
        return { ...data, data: data.data.map(normalizeBid) };
      }
      return data;
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch my bids" };
    }
  },

  getWonAuctions: async (): Promise<ApiResponse<Auction[]>> => {
    try {
      const response = await makeRequest("/api/auctions/my/won");
      const data = await response.json();
      if (data?.success && Array.isArray(data.data)) {
        return { ...data, data: data.data.map(normalizeAuction) };
      }
      return data;
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch won auctions" };
    }
  },

  getWatchedAuctions: async (): Promise<ApiResponse<Auction[]>> => {
    try {
      const response = await makeRequest("/api/auctions/my/watching");
      const data = await response.json();
      if (data?.success && Array.isArray(data.data)) {
        return { ...data, data: data.data.map(normalizeAuction) };
      }
      return data;
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch watched auctions" };
    }
  },

  createAuction: async (auctionData: {
    vehicleId: string;
    startingPrice: number;
    reservePrice?: number;
    buyNowPrice?: number;
    startTime: string;
    endTime: string;
    auctionType?: string;
    bidIncrement?: number;
    depositRequired?: boolean;
    depositAmount?: number;
  }): Promise<ApiResponse<Auction>> => {
    try {
      const response = await makeRequest("/api/auctions", {
        method: "POST",
        body: JSON.stringify(auctionData),
      });
      const data = await response.json();
      if (data?.success && data.data) {
        return { ...data, data: normalizeAuction(data.data) };
      }
      return data;
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to create auction" };
    }
  },

  getLiveServerStatus: async (): Promise<ApiResponse<any>> => {
    try {
      const response = await fetch(`${API_BASE}/api/auctions/live/status`);
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch live server status" };
    }
  },

  getLiveAuctionState: async (): Promise<ApiResponse<any>> => {
    try {
      const response = await fetch(`${API_BASE}/api/auctions/live/state`);
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to fetch live auction state" };
    }
  },

  placeLiveBid: async (amount: number): Promise<ApiResponse<any>> => {
    try {
      const response = await makeRequest("/api/auctions/live/bid", {
        method: "POST",
        body: JSON.stringify({ amount }),
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to place live bid" };
    }
  },

  startLiveAuction: async (
    itemName: string,
    startingPrice: number
  ): Promise<ApiResponse<any>> => {
    try {
      const response = await makeRequest("/api/auctions/live/start", {
        method: "POST",
        body: JSON.stringify({ itemName, startingPrice }),
      });
      return await response.json();
    } catch (error: any) {
      return { success: false, error: error?.message || "Failed to start live auction" };
    }
  },
};
