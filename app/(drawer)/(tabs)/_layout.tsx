import {canSell,sellNavLabel} from "@/lib/closed-launch";
import React, { useEffect, useState } from "react";
import { useChatRealtime } from "@/contexts/ChatRealtimeContext";
import { AppState, Keyboard, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Link, useNavigation, usePathname, useRouter } from "expo-router";
import { Tabs, type BottomTabBarProps } from "expo-router/js-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/contexts/AuthContext";
import { notificationService } from "@/services/notification.service";
import { Market } from "@/constants/marketplace";
import { Hand2MartWordmark } from "@/components/ui/Hand2MartWordmark";
import { NativePressable } from "@/components/ui/NativePressable";
import type { MarketIcon } from "@/components/ui/MarketplaceControls";

const mainTabs: Partial<Record<string, { label: string; icon: MarketIcon; selectedIcon: MarketIcon }>> = {
  index: { label: "Home", icon: "home-outline", selectedIcon: "home" },
  Auction: { label: "Auctions", icon: "hammer-outline", selectedIcon: "hammer" },
  Sell: { label: "Sell", icon: "add-circle-outline", selectedIcon: "add-circle" },
  Bookings: { label: "Bookings", icon: "calendar-outline", selectedIcon: "calendar" },
  Profile: { label: "Profile", icon: "person-outline", selectedIcon: "person" },
};

function MarketplaceTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    if (Platform.OS === "web") return;
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (keyboardVisible) return null;

  return (
    <View role="tablist" style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 6), paddingLeft: insets.left + 4, paddingRight: insets.right + 4 }]}>
      {state.routes.map((route, index) => {
        const tab = mainTabs[route.name];
        if (!tab) return null;
        const selected = index === state.index;
        const color = selected ? Market.ink : Market.muted;
        return (
          <NativePressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            aria-selected={selected}
            onPress={() => {
              const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!selected && !event.defaultPrevented) navigateToTab(route.key);
            }}
            onLongPress={() => emitter.emit({ type: "tabLongPress", target: route.key })}
            style={({ pressed }) => [styles.tab, pressed && { opacity: 0.7 }]}
          >
            <View style={styles.tabIcon}>
              {selected ? <View pointerEvents="none" collapsable={false} style={styles.tabIndicator} /> : null}
              <Ionicons aria-hidden allowFontScaling={false} name={selected ? tab.selectedIcon : tab.icon} size={20} color={selected ? Market.surface : color} />
            </View>
            <Text maxFontSizeMultiplier={1.25} style={[styles.tabLabel, { color, fontWeight: selected ? "800" : "600" }]}>{tab.label}</Text>
          </NativePressable>
        );
      })}
    </View>
  );
}

const secondaryTab = {
  tabBarButton: () => null,
  tabBarItemStyle: { display: "none" as const },
};

const browseLinks = [
  { label: "Marketplace", href: "/" },
  { label: "Cars", href: "/Cars" },
  { label: "Bikes", href: "/Bikes" },
  { label: "Auctions", href: "/Auction" },
  { label: "Bookings", href: "/Bookings" },
] as const;

function HeaderIcon({
  icon, label, onPress, badge = 0, active,
}: {
  icon: MarketIcon;
  label: string;
  onPress: () => void;
  badge?: number;
  active: boolean;
}) {
  return (
    <NativePressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} unread` : label}
      accessibilityState={{ selected: active }}
      aria-pressed={active}
      onPress={onPress}
      style={({ pressed }) => ({
        ...styles.headerButton, backgroundColor: active || pressed ? Market.light : "transparent",
      })}
    >
      <Ionicons aria-hidden allowFontScaling={false} name={icon} size={21} color={Market.ink} />
      {badge > 0 ? (
        <View style={{ position: "absolute", top: 3, right: 2, minWidth: 16, paddingHorizontal: 3, borderRadius: 9, alignItems: "center", backgroundColor: Market.green }}>
          <Text allowFontScaling={false} style={{ color: Market.surface, fontSize: 10, lineHeight: 16, fontWeight: "800" }}>{badge > 9 ? "9+" : badge}</Text>
        </View>
      ) : null}
    </NativePressable>
  );
}

function MarketplaceHeader({ wide, unreadCount }: { wide: boolean; unreadCount: number }) {
  const { unread } = useChatRealtime();
  const router = useRouter();
  const navigation = useNavigation();
  const pathname = usePathname();
  const {user}=useAuth();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const availableWidth = width - insets.left - insets.right;
  const stacked = !wide && availableWidth < (fontScale > 1.1 ? 350 : 310);

  return (
    <View style={{ backgroundColor: Market.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Market.line, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
      <View style={[styles.header, { minHeight: wide ? 74 : 70, paddingHorizontal: wide ? 40 : 16 }, stacked && styles.stackedHeader]}>
        <View style={styles.headerIdentity}>
          {wide&&<NativePressable
            accessibilityRole="button"
            accessibilityLabel="Open navigation menu"
            onPress={() => navigation.dispatch({ type: "TOGGLE_DRAWER" })}
            style={({ pressed }) => [styles.headerButton, pressed && { backgroundColor: Market.light }]}
          >
            <Ionicons aria-hidden allowFontScaling={false} name="menu-outline" size={24} color={Market.ink} />
          </NativePressable>}
          <Link href="/" asChild>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Hand2Mart home"
              style={styles.brand}
            >
              <Hand2MartWordmark size={22} />
            </Pressable>
          </Link>
        </View>
        {wide ? (
          <View role="navigation" style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            {browseLinks.map(({ label, href }) => {
              const active = pathname === href;
              return (
                <Link key={href} href={href} asChild>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityState={{ selected: active }}
                    style={{ minHeight: 44, justifyContent: "center", borderRadius: 8, paddingHorizontal: 12, backgroundColor: active ? Market.light : Market.surface }}
                  >
                    <Text style={{ color: active ? Market.green : Market.muted, fontSize: 14, fontWeight: active ? "800" : "600" }}>{label}</Text>
                  </Pressable>
                </Link>
              );
            })}
          </View>
        ) : null}
        <View style={[styles.headerActions, stacked && { alignSelf: "flex-end" }]}>
          {wide ? (
            <>
              <HeaderIcon label="Messages" icon="chatbubble-ellipses-outline" badge={Object.keys(unread).length} active={pathname === "/chat"} onPress={() => router.navigate({ pathname: "/chat", params: { mode: "inbox" } })} />
              <HeaderIcon label="Saved wishlist" icon="heart-outline" active={pathname === "/Favorites"} onPress={() => router.navigate("/Favorites")} />
            </>
          ) : (
            <HeaderIcon label="Search vehicles" icon="search-outline" active={pathname === "/Cars"} onPress={() => router.navigate("/Cars")} />
          )}
          <HeaderIcon label="Notifications" icon="notifications-outline" badge={unreadCount} active={pathname === "/Notifications"} onPress={() => router.navigate("/Notifications")} />
          {!wide ? (
            <HeaderIcon label="Open navigation menu" icon="menu-outline" badge={Object.keys(unread).length} active={false} onPress={() => navigation.dispatch({ type: "TOGGLE_DRAWER" })} />
          ) : (
            <>
              <HeaderIcon label="Profile" icon="person-circle-outline" active={pathname === "/Profile"} onPress={() => router.navigate("/Profile")} />
              <Link href="/Sell" asChild>
                <Pressable
                  accessibilityRole="link"
                  accessibilityState={{ selected: pathname === "/Sell" }}
                  style={{ minHeight: 44, borderRadius: 25, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", gap: 6, marginLeft: 5, backgroundColor: canSell(user)?Market.ink:"transparent" }}
                >
                  {canSell(user)&&<Ionicons aria-hidden name="add" size={18} color={Market.surface} />}
                  <Text style={{ color: canSell(user)?Market.surface:Market.primary, fontWeight: "700", fontSize: 13 }}>{sellNavLabel(user)}</Text>
                </Pressable>
              </Link>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= Market.wideBreakpoint;
  const { isAuthenticated, user } = useAuth();
  const accountId = isAuthenticated ? user?.id : undefined;
  const [unread, setUnread] = useState<{ accountId: string; count: number }>();
  const unreadCount = unread && unread.accountId === accountId ? unread.count : 0;

  useEffect(() => {
    if (!accountId) return;
    let request = 0;
    const updateUnread = async () => {
      const id = ++request;
      const result = await notificationService.getUnreadCount();
      if (id === request && result.success && result.data) setUnread({ accountId, count: result.data.count });
    };
    const unsubscribe = notificationService.subscribeToChanges(() => void updateUnread());
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") void updateUnread();
    });
    void updateUnread();
    return () => {
      request += 1;
      unsubscribe();
      appState.remove();
    };
  }, [accountId]);

  return (
    <Tabs
      tabBar={(props) => wide ? null : <MarketplaceTabBar {...props} />}
      screenOptions={{
        header: () => <MarketplaceHeader wide={wide} unreadCount={unreadCount} />,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Hand2Mart" }} />
      <Tabs.Screen name="Auction" options={{ title: "Auctions" }} />
      <Tabs.Screen name="Sell" options={{ title: "Sell a vehicle" }} />
      <Tabs.Screen name="Bookings" options={{ title: "Bookings" }} />
      <Tabs.Screen name="Profile" options={{ title: "Profile" }} />
      <Tabs.Screen name="Cars" options={{ ...secondaryTab, title: "Cars" }} />
      <Tabs.Screen name="Bikes" options={{ ...secondaryTab, title: "Bikes" }} />
      <Tabs.Screen name="Favorites" options={{ ...secondaryTab, title: "Saved vehicles" }} />
      <Tabs.Screen name="Messages" options={{ ...secondaryTab, title: "Messages" }} />
      <Tabs.Screen name="Notifications" options={{ ...secondaryTab, title: "Notifications" }} />
      <Tabs.Screen name="Help" options={{ ...secondaryTab, title: "Help and support" }} />
      <Tabs.Screen name="AgentNetwork" options={{ ...secondaryTab, title: "Agent network" }} />
      <Tabs.Screen name="OwnerReviews" options={{ ...secondaryTab, title: "Owner reviews" }} />
      <Tabs.Screen name="Dealers" options={{ ...secondaryTab, title: "Dealerships" }} />
      <Tabs.Screen name="Tools" options={{ ...secondaryTab, title: "Tools" }} />
      <Tabs.Screen name="Assistant" options={{ ...secondaryTab, title: "Assistant" }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  header: { width: "100%", maxWidth: Market.maxWidth, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8 },
  stackedHeader: { flexDirection: "column", alignItems: "stretch", gap: 0, paddingBottom: 4 },
  headerIdentity: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 4 },
  headerButton: { width: 44, height: 44, flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  brand: { minWidth: 0, flexShrink: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  headerActions: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 2 },
  tabBar: { flexDirection: "row", backgroundColor: Market.surface, borderTopWidth: 1, borderTopColor: Market.line, paddingTop: 3 },
  tab: { flex: 1, minWidth: 0, minHeight: 51, paddingHorizontal: 1, paddingVertical: 2, alignItems: "center", justifyContent: "center", gap: 1 },
  tabIcon: { width: 40, height: 26, alignItems: "center", justifyContent: "center" },
  tabIndicator: { ...StyleSheet.absoluteFill, backgroundColor: Market.ink, borderRadius: 8, overflow: "hidden" },
  tabLabel: { fontSize: 11, lineHeight: 15, textAlign: "center" },
});
