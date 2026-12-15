import { AccessibilityInfo, Linking, Platform } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { InterTight_600SemiBold } from "@expo-google-fonts/inter-tight/600SemiBold";
import { InterTight_700Bold } from "@expo-google-fonts/inter-tight/700Bold";
import { IntroActive, OpeningIntro } from "@/components/motion/OpeningIntro";
import React from "react";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "@/global.css";
import { AuthProvider, useAuth } from "../contexts/AuthContext";
import { WishlistProvider } from "../contexts/WishlistContext";
import { SupportSessionBanner } from "@/components/tools/SupportSessionBanner";
import { PendingPolicyGate } from "@/components/PolicyAgreement";
import { ChatRealtimeProvider } from "@/contexts/ChatRealtimeContext";
import { ChatAlerts } from "@/components/chat/ChatAlerts";
import { ToastProvider } from "../components/ui/ToastBanner";

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    InterTight_600SemiBold,
    InterTight_700Bold,
  });
  const [intro, setIntro] = React.useState<boolean>();
  const finish = React.useCallback(() => setIntro(false), []);
  React.useEffect(() => {
    let active = true;
    Promise.all([AccessibilityInfo.isReduceMotionEnabled(), Linking.getInitialURL()])
      .then(([reduced, url]) => {
        const home =
          Platform.OS === "web" ? window.location.pathname === "/" && !window.location.search : !url;
        if (active) setIntro(home && !reduced);
      })
      .catch(() => {
        if (active) finish();
      });
    return () => {
      active = false;
    };
  }, [finish]);
  if ((!loaded && !error) || intro === undefined) return null;

  return (
    <GestureHandlerRootView onLayout={() => void SplashScreen.hideAsync()} style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <IntroActive.Provider value={intro}>
            <StatusBar style={intro ? "light" : "dark"} />
            <AccountNavigation />
            {intro && <OpeningIntro onFinish={finish} />}
          </IntroActive.Provider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AccountNavigation() {
  const intro = React.useContext(IntroActive);
  const { user, isImpersonating } = useAuth();
  // Reset account screens and subscriptions at each support boundary.
  // Normal sign-in keeps the current navigation entry and its return path.
  return (
    <ToastProvider key={isImpersonating ? user?.id : "primary"}>
      <SupportSessionBanner />
      <ChatRealtimeProvider>
        <WishlistProvider>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: "#FFFFFF" },
              headerTintColor: "#0F1729",
              headerTitleStyle: { fontWeight: "800", fontSize: 16 },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: "#F7F7F2" },
            }}
          >
            <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
            <Stack.Screen name="admin/index" options={{ title: "Hand2Mart Admin" }} />
            <Stack.Screen name="admin/expert-review" options={{ title: "Vehicle assessment" }} />
            <Stack.Screen name="dealer/index" options={{ title: "Dealer workspace" }} />
            <Stack.Screen name="dealer/kyc" options={{ title: "Dealer KYC" }} />
            <Stack.Screen name="dealer-dashboard" options={{ headerShown: false }} />
            <Stack.Screen name="vehicles/index" options={{ headerShown: false }} />
            <Stack.Screen name="demo/whatsapp" options={{ headerShown: false }} />
            <Stack.Screen name="login" options={{ headerShown: false }} />
            <Stack.Screen name="sell" options={{ headerShown: false }} />
            <Stack.Screen name="agents" options={{ title: "Hand2Mart agents" }} />
            <Stack.Screen name="agents/join" options={{ title: "Agent network" }} />
            <Stack.Screen name="write-review/index" options={{ title: "Owner reviews" }} />
            <Stack.Screen name="write-review/[vehicleId]" options={{ title: "Owner review" }} />
            <Stack.Screen name="+not-found" options={{ title: "Page not found" }} />
            <Stack.Screen name="chat" options={{ headerShown: false }} />
            <Stack.Screen name="auction/[id]" options={{ headerShown: false }} />
            <Stack.Screen
              name="live-auction"
              options={{
                title: "Live Spotlight Room",
                headerStyle: { backgroundColor: "#020617" },
                statusBarStyle: "light",
                headerTintColor: "#FFFFFF",
              }}
            />
            <Stack.Screen name="components/Auctionroom" options={{ title: "Auction room" }} />
            <Stack.Screen name="components/VechicleDetails" options={{ headerShown: false }} />
            <Stack.Screen name="vehicles/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="auth/index" options={{ headerShown: false }} />
            <Stack.Screen name="auth/callback" options={{ headerShown: false, presentation: "modal" }} />
          </Stack>
          <ChatAlerts />
          {!intro && <PendingPolicyGate />}
        </WishlistProvider>
      </ChatRealtimeProvider>
    </ToastProvider>
  );
}
