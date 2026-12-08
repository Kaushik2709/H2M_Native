import { Platform } from "react-native";

// Expo embeds these public settings in the client bundle. Use an origin without /api.
const productionOrigin = "https://api.hand2mart.com";

const configuredOrigin = process.env.EXPO_PUBLIC_API_BASE?.trim().replace(/\/+$/, "");
const nativeOrigin = process.env.EXPO_PUBLIC_NATIVE_API_BASE?.trim().replace(/\/+$/, "");
const isLoopback = configuredOrigin && /^https?:\/\/(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d+)?(?:\/|$)/i.test(configuredOrigin);

// A web development override can point at this computer. A handset's loopback
// address points at the handset unless a developer explicitly sets up USB forwarding.
export const API_ORIGIN = Platform.OS === "web"
  ? configuredOrigin || productionOrigin
  : nativeOrigin || (!isLoopback && configuredOrigin) || productionOrigin;

const previewOrigin = Platform.OS === "web" && __DEV__ && typeof window !== "undefined"
  && /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(window.location.origin)
  ? window.location.origin
  : undefined;

// Expo forwards same-origin HTTP requests to production for the local web preview.
export const API_BASE = previewOrigin && API_ORIGIN === productionOrigin ? previewOrigin : API_ORIGIN;

// The room-based Go service requires its own published origin and is optional.
// Persisted auctions use authenticated Node REST when a room service is unavailable.
export const AUCTION_WS_BASE =
  process.env.EXPO_PUBLIC_AUCTION_WS_BASE?.trim().replace(/\/+$/, "") || "";

export const API_WS_BASE = API_ORIGIN.replace(/^http/, "ws");
