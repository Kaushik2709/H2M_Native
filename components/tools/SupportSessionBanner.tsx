import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastBanner";
import { useAuth } from "@/contexts/AuthContext";

export function SupportSessionBanner() {
  const { isImpersonating, endSupportSession, user, supportNavigation, clearSupportNavigation } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!supportNavigation) return;
    const timer = setTimeout(() => {
      if (router.canDismiss()) router.dismissAll();
      router.replace(supportNavigation === "target"
        ? user?.userType === "dealer" ? "/dealer" : "/"
        : { pathname: "/admin", params: { tab: "users" } });
      clearSupportNavigation();
      if (supportNavigation === "expired") showToast("Support session ended", "You have returned to your administrator account.", "info");
    }, 0);
    return () => clearTimeout(timer);
  }, [clearSupportNavigation, router, showToast, supportNavigation, user?.userType]);
  if (!isImpersonating) return null;
  const end = async () => {
    setBusy(true);
    const result = await endSupportSession();
    setBusy(false);
    if (!result.success) showToast("Could not return to admin", result.error, "error");
  };
  return (
    <View style={{ paddingTop: insets.top + 8 }} className="flex-row flex-wrap items-center justify-between gap-2 bg-amber-50 px-4 py-2">
      <Text className="text-amber-950 font-semibold" accessibilityLiveRegion="polite">Support session · {[user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.email}</Text>
      <Button title="Return to admin" size="sm" variant="secondary" loading={busy} onPress={() => void end()} />
    </View>
  );
}
