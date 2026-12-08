import { API_BASE } from "@/config/api";
import { authService } from "@/services/auth.service";
import type { ApiResponse } from "@/types";

export type RouteRequest = {
  path: `/api/${string}`;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: Record<string, unknown> | FormData;
  timeoutMs?: number;
};

export async function requestRoute<T>(request: RouteRequest, requiresAuth = true): Promise<ApiResponse<T>> {
  const options: RequestInit = {
    method: request.method || "GET",
    body: request.body instanceof FormData ? request.body : request.body && JSON.stringify(request.body),
  };
  if (typeof options.body === "string") options.headers = { "Content-Type": "application/json" };
  const controller = request.timeoutMs ? new AbortController() : undefined;
  const timeout = controller ? setTimeout(() => controller.abort(), request.timeoutMs) : undefined;
  if (controller) options.signal = controller.signal;
  try {
    const response = requiresAuth
      ? await authService.makeAuthenticatedRequest(request.path, options)
      : await fetch(API_BASE + request.path, options);
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const retryHeader = response.headers.get("Retry-After") ?? response.headers.get("RateLimit-Reset");
      const retrySeconds = retryHeader && /^\d+$/.test(retryHeader) ? Number(retryHeader) :
        retryHeader ? Math.max(0, Math.ceil((Date.parse(retryHeader) - Date.now()) / 1000)) : undefined;
      const messages: Record<number, string> = {
        401: "Your session expired. Sign in to continue.",
        403: "You do not have access to this resource.",
        404: "This resource is unavailable.",
      };
      let error = typeof result?.error === "string" ? result.error : messages[response.status] || `Request failed (HTTP ${response.status}).`;
      if (response.status === 429 && retrySeconds && Number.isFinite(retrySeconds)) error += ` Try again in ${retrySeconds} seconds.`;
      return { success: false, status: response.status, error, code: result?.code, field: result?.field,
        retryAfter: retrySeconds && Number.isFinite(retrySeconds) ? retrySeconds : undefined,
        threadId: result?.threadId, messageId: result?.messageId, saved: result?.saved };

    }
    if (result?.success === false) return result;
    if (result && typeof result.success === "boolean") return result;
    return result ? { success: true, data: result as T } : { success: false, error: "The API returned an invalid response." };
  } catch {
    return { success: false, code: controller?.signal.aborted ? "request_timeout" : "network_unavailable",
      error: controller?.signal.aborted ? "The request timed out. Try again." : "Could not reach Hand2Mart. Try again." };
  } finally {
    clearTimeout(timeout);
  }
}
