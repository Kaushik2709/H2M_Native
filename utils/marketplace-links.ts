import type { Href } from "expo-router";

export function marketplaceDestination(url?: string | null, fromAssistant = false): Href | undefined {
  if (!url || !/^(?:https?:\/\/|\/(?!\/))/i.test(url) || /[\\\x00-\x1f]/.test(url)) return undefined;
  try {
    const origin = "https://hand2mart.com";
    const target = new URL(url, origin);
    if (target.username || target.password) return;
    if (![origin, "https://hand2mart.me", "https://app.hand2mart.me", "https://app.hand2mart.com"].includes(target.origin)&&!(__DEV__&&target.hostname==="localhost")) return;
    const [, section, id] = target.pathname.split("/");
    if (section === "vehicles" && id) {
      const vehicleId = decodeURIComponent(id);
      if (fromAssistant && !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(vehicleId)) return;
      return { pathname: "/vehicles/[id]", params: { id: vehicleId, inspect: target.searchParams.get("inspect") === "1" ? "1" : undefined } };
    }
    if (section === "sell") return "/Sell";
    if (section === "test-drives") return { pathname: "/Bookings", params: { tab: "testdrives" } };
    if (section === "purchase-requests") return { pathname: "/Bookings", params: { tab: "offers" } };
    if ((section === "auctions" || section === "auction") && id) return { pathname: "/auction/[id]", params: { id: decodeURIComponent(id) } };
    if (section === "chat") return { pathname: "/chat", params: {
      listing:target.searchParams.get("listing")||undefined,
      text:target.searchParams.get("text")||undefined,
      thread: target.searchParams.get("thread") || undefined,
      mode: target.searchParams.get("mode") || undefined,
      inbox: target.searchParams.get("inbox") || undefined,
    } };
    if (section === "dealer-dashboard" || section === "dealer") {
      const tab = target.searchParams.get("tab");
      if (tab === "inbound" || tab === "purchase-requests" || tab === "bookings") {
        return { pathname: "/Bookings", params: { incoming: "1", tab: tab === "purchase-requests" ? "offers" : tab === "bookings" ? "testdrives" : "bookings" } };
      }
      return { pathname: "/dealer", params: { fix: target.searchParams.get("fix") || undefined } };
    }
    if (section === "profile" && target.searchParams.get("tab") === "test-drives") return { pathname: "/Bookings", params: { tab: "testdrives", incoming: "0" } };
    if (section === "bookings") {
      const tab = target.searchParams.get("tab");
      return tab === "testdrives" || tab === "offers" ? { pathname: "/Bookings", params: { tab } } : "/Bookings";
    }
    if (section === "admin" && !fromAssistant) return id === "expert-review" ? { pathname: "/admin/expert-review", params: { vehicleId: target.searchParams.get("vehicleId") || undefined } } : { pathname: "/admin", params: { tab: target.searchParams.get("tab") || undefined } };
    if (section === "settings" || section === "profile") return "/Profile";
    if (section === "wishlist") return "/Favorites";
  } catch {
    return undefined;
  }
}
