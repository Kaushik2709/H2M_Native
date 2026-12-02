import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

export const FALLBACK_VEHICLE_IMAGE =
  "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1200&q=80";

/**
 * Format INR currency cleanly (e.g. ₹12,50,000)
 */
export const formatINR = (amount?: number | null): string => {
  if (typeof amount !== "number" || Number.isNaN(amount)) return "—";
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `₹${Math.round(amount).toLocaleString("en-IN")}`;
  }
};

/**
 * Format compact INR currency for cards/badges (e.g. ₹12.50 L, ₹1.20 Cr)
 */
export const formatCompactINR = (amount?: number | null): string => {
  if (typeof amount !== "number" || Number.isNaN(amount)) return "—";
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
  return formatINR(amount);
};

/**
 * Format odometer kilometers cleanly
 */
export const formatKilometers = (km?: number | null, compact = false): string => {
  if (typeof km !== "number" || Number.isNaN(km)) return "—";
  if (compact && km >= 1000) {
    return `${(km / 1000).toFixed(km >= 10000 ? 0 : 1)}k km`;
  }
  return `${km.toLocaleString("en-IN")} km`;
};

/**
 * Format remaining time from ISO timestamp or seconds
 */
export const formatCountdown = (seconds: number | null | undefined): string => {
  if (seconds === null || seconds === undefined || seconds < 0) return "--:--";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
};

export const formatTimeLeft = (endTime?: string | null): string => {
  if (!endTime) return "—";
  const end = new Date(endTime).getTime();
  if (Number.isNaN(end)) return "—";
  const diff = end - Date.now();
  if (diff <= 0) return "Ended";

  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h`;
  }
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
};

export const formatShortDate = (iso?: string | null): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export const formatRelativeTime = (iso?: string | null): string => {
  if (!iso) return "";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return formatShortDate(iso);
};

export const getVehicleImageUrl = (images?: string[] | null): string => {
  if (Array.isArray(images) && images.length > 0 && typeof images[0] === "string" && images[0].trim()) {
    return images[0];
  }
  return FALLBACK_VEHICLE_IMAGE;
};

export const triggerHaptic = (
  style: "light" | "medium" | "heavy" | "success" | "warning" | "error" = "light"
) => {
  if (Platform.OS === "web") return;
  try {
    if (style === "success") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (style === "warning") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } else if (style === "error") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else if (style === "heavy") {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } else if (style === "medium") {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Ignore on unsupported devices
  }
};
