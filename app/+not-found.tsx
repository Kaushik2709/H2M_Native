import { useRouter } from "expo-router";
import { View } from "react-native";
import { EmptyState } from "@/components/ui/EmptyState";

export default function NotFound() {
  const router = useRouter();
  return (
    <View className="flex-1 justify-center bg-market-canvas p-6">
      <EmptyState icon="compass-outline" title="Page not found"
        description="This Hand2Mart page may have moved."
        actionLabel="Back to marketplace" onAction={() => router.replace("/")} />
    </View>
  );
}
