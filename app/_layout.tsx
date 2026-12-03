import React from "react";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "@/global.css";
import { AuthProvider } from "../contexts/AuthContext";
import { WishlistProvider } from "../contexts/WishlistContext";
import { SupportSessionBanner } from "@/components/tools/SupportSessionBanner";
import { ChatAlerts } from "@/components/chat/ChatAlerts";
import { ToastProvider } from "../components/ui/ToastBanner";

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <WishlistProvider>
            <ToastProvider>
              <SupportSessionBanner />
              <Stack
                screenOptions={{
                  headerStyle: { backgroundColor: "#FFFFFF" },
                  headerTintColor: "#0F172A",
                  headerTitleStyle: { fontWeight: "800", fontSize: 16 },
                  headerShadowVisible: false,
                  contentStyle: { backgroundColor: "#F6F7F3" },
                }}
              >
                <Stack.Screen
                  name="(drawer)"
                  options={{
                    headerShown: false,
                  }}
                />
                <Stack.Screen
                  name="auction/[id]"
                  options={{
                    headerShown: false,
                  }}
                />
                <Stack.Screen
                  name="live-auction"
                  options={{
                    title: "Live Spotlight Room",
                    headerStyle: { backgroundColor: "#020617" },
                    headerTintColor: "#FFFFFF",
                  }}
                />
                <Stack.Screen name="components/Auctionroom" options={{ title: "Auction room" }} />
                <Stack.Screen
                  name="components/VechicleDetails"
                  options={{
                    headerShown: false,
                  }}
                />
                <Stack.Screen name="auth/index" options={{ headerShown: false }} />
                <Stack.Screen
                  name="auth/callback"
                  options={{
                    headerShown: false,
                    presentation: "modal",
                  }}
                />
              </Stack>
              <ChatAlerts />
            </ToastProvider>
          </WishlistProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
