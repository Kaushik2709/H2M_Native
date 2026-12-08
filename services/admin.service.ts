import { requestRoute } from "./route-request";
import type { ApiResponse, User } from "@/types";

export type AdminListing = {
  id: string; title: string; brand?: string; model?: string; year?: number; variant?: string | null; city?: string;
  price: number | string; images?: string[]; listing_status?: string; spec_id?: string | null; rc_document_url?: string | null;
  rc_registered_name?: string | null; registration_number?: string | null; certificate_images?: string[];
  dealer?: { dealership_name?: string; status?: string } | null;
};

export type AdminDealer = {
  id: string; status: string; dealershipName?: string; dealership_name?: string; businessAddress?: unknown;
  business_address?: unknown; address?: unknown; gstNumber?: string; gst_number?: string; licenseNumber?: string; license_number?: string;
};

export type AdminUser = Partial<User> & {
  id: string; first_name?: string; last_name?: string; user_type?: User["userType"]; is_kyc_verified?: boolean;
  is_active?: boolean; avatar_url?: string; lastLoginAt?: string; lastLogin?: string; last_login_at?: string; last_login?: string;
};

export type KycRow = {
  id: string; verificationId?: string; name?: string; dealershipName?: string; email?: string; userType?: string;
  submittedAt?: string; documents?: Record<string, unknown>; [key: string]: unknown;
};

export type PlatformMetrics = Partial<Record<"totalVehicles" | "totalUsers" | "totalDealers" |
  "pendingDealerVerifications" | "totalTransactions" | "activeAuctions", number>>;

export type DemandRow = {
  id: string; brand: string; model?: string; year?: number; variant?: string; searches: number; liveListings: number;
  inStock: boolean; inCatalogue?: boolean; lastSearchedAt?: string;
};

export type PendingDealers = { rows: AdminDealer[]; total: number; incomplete: boolean };

const array = <T>(result: ApiResponse<T[]>): T[] | undefined =>
  result.success && Array.isArray(result.data) ? result.data : undefined;

export async function loadPendingDealers(): Promise<PendingDealers | undefined> {
  const dealers = new Map<string, AdminDealer>();
  let total = 0;
  for (let page = 1; page <= 10; page += 1) {
    const result = await requestRoute<AdminDealer[]>({ path: `/api/dealers?status=pending&page=${page}&limit=200` });
    const rows = array(result);
    if (!rows) return page === 1 ? undefined : { rows: [...dealers.values()], total, incomplete: true };
    for (const row of rows) if (row.id && row.status === "pending") dealers.set(row.id, row);
    total = Math.max(total, result.pagination?.total || 0, dealers.size);
    const pages = result.pagination?.totalPages;
    if (!rows.length || (typeof pages === "number" ? page >= pages : rows.length < 200)) {
      return { rows: [...dealers.values()], total, incomplete: dealers.size < total };
    }
  }
  return { rows: [...dealers.values()], total, incomplete: true };
}

export function normalizeAdminUser(account: AdminUser): User {
  return {
    ...account, email: account.email || "", firstName: account.firstName ?? account.first_name,
    lastName: account.lastName ?? account.last_name, avatarUrl: account.avatarUrl ?? account.avatar_url,
    userType: account.userType ?? account.user_type ?? "buyer", isActive: account.isActive ?? account.is_active ?? true,
    isKycVerified: account.isKycVerified ?? account.is_kyc_verified ?? false,
    createdAt: account.createdAt ?? "", updatedAt: account.updatedAt ?? "",
  };
}

const cleanText = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : undefined;
const cleanCount = (value: unknown) => {
  const number = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0;
};

export function normalizeDemand(row: Record<string, unknown>, index: number): DemandRow {
  const liveListings = cleanCount(row.liveListings ?? row.live_listings);
  const catalogue = row.inCatalogue ?? row.in_catalogue;
  const year = cleanCount(row.year);
  return {
    id: cleanText(row.id) ?? (typeof row.id === "number" ? String(row.id) : String(index)),
    brand: cleanText(row.brand ?? row.make) || "Unknown make", model: cleanText(row.model),
    variant: cleanText(row.variant), year: year || undefined,
    searches: cleanCount(row.searchCount ?? row.search_count ?? row.searches ?? row.count),
    liveListings, inStock: typeof row.inStock === "boolean" ? row.inStock : liveListings > 0,
    inCatalogue: typeof catalogue === "boolean" ? catalogue : undefined,
    lastSearchedAt: cleanText(row.lastSearchedAt ?? row.last_searched_at),
  };
}

export function kycDocuments(row: KycRow) {
  const links: { label: string; url: string }[] = [];
  const add = (record: Record<string, unknown>, parent?: string) => {
    for (const [name, value] of Object.entries(record)) {
      const key = [parent, name].filter(Boolean).join(" ");
      if (typeof value === "string" && /^(?:https?:\/\/|\/api\/chat\/documents\/)/i.test(value)) {
        const label = key.replace(/(?:_?\s*url)$/i, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replaceAll("_", " ").trim();
        links.push({ label: label || "Document", url: value });
      } else if (parent !== undefined && value && typeof value === "object" && !Array.isArray(value)) {
        add(value as Record<string, unknown>, key.trim());
      }
    }
  };
  add(row);
  if (row.documents && !Array.isArray(row.documents)) add(row.documents, "");
  return links;
}

export const adminService = {
  metrics: () => requestRoute<PlatformMetrics>({ path: "/api/system/metrics" }),
  listings: () => requestRoute<AdminListing[]>({ path: "/api/admin/listings?status=pending_approval" }),
  dealers: () => requestRoute<AdminDealer[]>({ path: "/api/dealers?limit=200" }),
  users: () => requestRoute<AdminUser[]>({ path: "/api/admin/users?limit=100" }),
  kyc: () => requestRoute<{ users: KycRow[]; dealers: KycRow[] }>({ path: "/api/kyc/admin/pending" }),
  demand: () => requestRoute<Record<string, unknown>[]>({ path: "/api/admin/search-demand?limit=200" }),
  approveListing: (id: string) => requestRoute({ path: `/api/admin/listings/${encodeURIComponent(id)}/approve`, method: "POST", body: { rcMatch: "matched" } }),
  correctListing: (id: string, reason: string) => requestRoute({ path: `/api/admin/listings/${encodeURIComponent(id)}/reject`, method: "POST", body: { reason } }),
  verifyTrade: (id: string) => requestRoute({ path: `/api/admin/dealers/${encodeURIComponent(id)}/verify-trade`, method: "POST" }),
  decideKyc: (kind: "user" | "dealer", id: string, reason?: string) => requestRoute({
    path: `/api/kyc/admin/${kind}/${encodeURIComponent(id)}/${reason === undefined ? "verify" : "reject"}`, method: "PUT",
    body: reason === undefined ? undefined : { reason },
  }),
  addAdmin: (body: { firstName: string; lastName: string; email: string; password: string; phone?: string }) =>
    requestRoute({ path: "/api/admin/users", method: "POST", body }),
};
