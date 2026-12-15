import React, { useEffect, useRef } from "react";
import { ActivityIndicator, Platform, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { authService, googleSignInErrorMessage, takeGoogleListingChat } from "../../services/auth.service";
import { takeWorkflowDestination } from "@/utils/auth-next";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../components/ui/ToastBanner";

export default function AuthCallback() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const { showToast } = useToast();
  const params = useLocalSearchParams<{
    code?: string;
    error?: string;
  }>();

  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const returnToApp = async (successful = false) => {
      const next = await takeWorkflowDestination();
      const listingChat = takeGoogleListingChat();
      if (next) router.replace(successful ? next : { pathname: "/auth", params: { next: String(next) } });
      else if (listingChat) router.replace({ pathname: "/chat", params: listingChat });
      else if (Platform.OS !== "web" && router.canGoBack()) router.back();
      else router.replace("/(drawer)/(tabs)/Profile");
    };
    const handleCallback = async () => {
      try {
        if (params.error) {
          showToast("Sign-in failed", googleSignInErrorMessage(params.error), "error");
          returnToApp();
          return;
        }

        // Check URL hash fragment on web as well (#code=...)
        let hashCode: string | null = null;
        if (Platform.OS === "web" && typeof window !== "undefined" && window.location.hash) {
          const hashParams = new URLSearchParams(window.location.hash.slice(1));
          hashCode = hashParams.get("code");
        }

        const code = params.code || hashCode;
        if (code) {
          if (Platform.OS === "web") window.history.replaceState(null, "", window.location.pathname);
          const res = await authService.exchangeGoogleCode(String(code));
          if (res.success) {
            await refreshUser();
            showToast("Signed in", "Welcome to Hand2Mart", "success");
          } else {
            showToast("Sign-in failed", res.error || "Code exchange failed", "error");
          }
          await returnToApp(res.success);
          return;
        }

        await returnToApp();
      } catch (err: any) {
        showToast("Sign-in error", err?.message || "Failed to complete sign-in", "error");
        returnToApp();
      }
    };

    void handleCallback();
  }, [params.code, params.error, refreshUser, router, showToast]);

  return (
    <View className="flex-1 bg-market-canvas items-center justify-center px-6">
      <ActivityIndicator size="large" color="#0F1729" />
      <Text className="text-slate-800 font-bold text-base mt-4">Completing sign-in…</Text>
      <Text className="text-slate-400 text-xs mt-1">Securing your Hand2Mart session</Text>
    </View>
  );
}
