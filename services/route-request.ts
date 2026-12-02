import { API_BASE } from "@/config/api";
import { authService } from "@/services/auth.service";
import type { ApiResponse } from "@/types";

export type RouteRequest = {
  path: `/api/${string}`;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: Record<string, unknown> | FormData;
};

export async function requestRoute<T>(request: RouteRequest, requiresAuth = true): Promise<ApiResponse<T>> {
  const options: RequestInit = {
    method: request.method || "GET",
    body: request.body instanceof FormData ? request.body : request.body && JSON.stringify(request.body),
  };
  if (typeof options.body === "string") options.headers = { "Content-Type": "application/json" };
  try {
    const response = requiresAuth
      ? await authService.makeAuthenticatedRequest(request.path, options)
      : await fetch(API_BASE + request.path, options);
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        success: false,
        error: typeof result?.error === "string" ? result.error : `Request failed (HTTP ${response.status}).`,
        code: result?.code,
      };
    }
    if (result?.success === false) return result;
    if (result && typeof result.success === "boolean") return result;
    return result ? { success: true, data: result as T } : { success: false, error: "The API returned an invalid response." };
  } catch {
    return { success: false, error: "Could not reach Hand2Mart. Try again." };
  }
}
