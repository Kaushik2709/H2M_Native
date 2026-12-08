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

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <AccountNavigation />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AccountNavigation() {
  const { user, isImpersonating } = useAuth();
  // Reset account screens and subscriptions at each support boundary.
  // Normal sign-in keeps the current navigation entry and its return path.
  return (
    <ToastProvider key={isImpersonating ? user?.id : "primary"}>
      <SupportSessionBanner />
      <ChatRealtimeProvider>
        <WishlistProvider>
          <Stack screenOptions={{
            headerStyle: { backgroundColor: "#FFFFFF" }, headerTintColor: "#0F172A",
            headerTitleStyle: { fontWeight: "800", fontSize: 16 }, headerShadowVisible: false,
            contentStyle: { backgroundColor: "#F6F7F3" },
          }}>
            <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
            <Stack.Screen name="chat" options={{ title: "Conversations" }} />
            <Stack.Screen name="auction/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="live-auction" options={{ title: "Live Spotlight Room", headerStyle: { backgroundColor: "#020617" }, headerTintColor: "#FFFFFF" }} />
            <Stack.Screen name="components/Auctionroom" options={{ title: "Auction room" }} />
            <Stack.Screen name="components/VechicleDetails" options={{ headerShown: false }} />
            <Stack.Screen name="vehicles/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="auth/index" options={{ headerShown: false }} />
            <Stack.Screen name="auth/callback" options={{ headerShown: false, presentation: "modal" }} />
          </Stack>
          <ChatAlerts />
          <PendingPolicyGate />
        </WishlistProvider>
      </ChatRealtimeProvider>
    </ToastProvider>
  );
}
