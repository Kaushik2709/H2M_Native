import {sellNavLabel} from "@/lib/closed-launch";
import {useAuth} from "@/contexts/AuthContext";
import { Drawer, DrawerContentScrollView, useDrawerStatus, type DrawerContentComponentProps } from "expo-router/drawer";
import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import { Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Hand2MartWordmark } from "@/components/ui/Hand2MartWordmark";
import { NativePressable } from "@/components/ui/NativePressable";
import { Market } from "@/constants/marketplace";

const links = [
  { title: "Marketplace", icon: "home-outline", href: "/" },
  { title: "Browse cars", icon: "car-sport-outline", href: "/Cars" },
  { title: "Browse bikes", icon: "bicycle-outline", href: "/Bikes" },
  { title: "Dealerships", icon: "storefront-outline", href: "/Dealers" },
  { title: "Auctions", icon: "hammer-outline", href: "/Auction" },
  { title: "Sell a vehicle", icon: "add-circle-outline", href: "/Sell" },
  { title: "Bookings", icon: "calendar-outline", href: "/Bookings" },
  { title: "Saved vehicles", icon: "heart-outline", href: "/Favorites" },
  { title: "Chat", icon: "chatbubbles-outline", href: "/chat" },
  { title: "Notifications", icon: "notifications-outline", href: "/Notifications" },
  { title: "Profile", icon: "person-outline", href: "/Profile" },
  { title: "Assistant", icon: "sparkles-outline", href: "/Assistant" },
  { title: "Agent network", icon: "people-outline", href: "/agents" },
  { title: "Help and support", icon: "help-circle-outline", href: "/Help" },
  { title: "Tools", icon: "grid-outline", href: "/Tools" },
] as const;

function MarketplaceDrawer(props: DrawerContentComponentProps) {
  const {user}=useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const open = useDrawerStatus() === "open";
  const { width } = useWindowDimensions();
  const mobile = Platform.OS !== "web" || width < Market.mobileBreakpoint;

  return (
    <DrawerContentScrollView {...props}>
      {mobile || open ? (
        <View aria-hidden={!open} style={styles.content}>
          <View style={mobile && styles.mobileHeading}>
            <View style={[styles.title, mobile && styles.mobileTitle]}><Hand2MartWordmark size={23} heading /></View>
            {mobile ? (
              <NativePressable accessibilityRole="button" accessibilityLabel="Close navigation menu"
                tabIndex={open ? undefined : -1}
                onPress={() => props.navigation.closeDrawer()}
                style={({ pressed }) => [styles.close, pressed && styles.selected]}
              >
                <Ionicons aria-hidden allowFontScaling={false} name="close-outline" size={24} color={Market.ink} />
              </NativePressable>
            ) : null}
          </View>
          {links.map((link, index) => {
            const selected = pathname === link.href;
            const title=link.href==="/Sell"?sellNavLabel(user):link.title;
            const color = selected ? Market.primaryStrong : Market.muted;
            return (
              <NativePressable
                key={link.href}
                accessibilityRole="button"
                accessibilityLabel={title}
                tabIndex={open ? undefined : -1}
                accessibilityState={{ selected }}
                aria-current={selected ? "page" : undefined}
                style={({ pressed }) => [
                  styles.item,
                  mobile && (index === 5 || index === 10) && styles.groupStart,
                  selected && styles.selected,
                  pressed && { opacity: 0.72 },
                ]}
                onPress={() => {
                  router.navigate(link.href);
                  props.navigation.closeDrawer();
                }}
              >
                <Ionicons aria-hidden allowFontScaling={false} name={link.icon} color={color} size={21} />
                <Text style={[styles.label, { color, fontWeight: selected ? "800" : "600" }]}>{title}</Text>
                {mobile && selected ? <Ionicons aria-hidden allowFontScaling={false} name="checkmark" size={17} color={color} /> : null}
              </NativePressable>
            );
          })}
        </View>
      ) : null}
    </DrawerContentScrollView>
  );
}

export default function DrawerLayout() {
  const { width } = useWindowDimensions();
  const mobile = Platform.OS !== "web" || width < Market.mobileBreakpoint;
  return (
    <Drawer
      screenOptions={{
        headerShown: false,
        drawerType: mobile ? "front" : undefined,
        drawerStyle: { width: Math.min(304, width * 0.88), backgroundColor: Market.surface },
      }}
      drawerContent={(props) => <MarketplaceDrawer {...props} />}
    >
      <Drawer.Screen name="(tabs)" />
    </Drawer>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  title: { marginHorizontal: 12, marginTop: 8, marginBottom: 12 },
  item: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, flexDirection: "row", alignItems: "center", gap: 12 },
  mobileHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingBottom: 6, marginBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Market.line },
  mobileTitle: { flex: 1, marginTop: 0, marginBottom: 0 },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  groupStart: { marginTop: 8 },
  selected: { backgroundColor: Market.light },
  label: { flex: 1, minWidth: 0, fontSize: 15 },
});
