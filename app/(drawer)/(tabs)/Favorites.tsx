import React, { useState } from "react";
import { RefreshControl, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { useWishlist } from "@/contexts/WishlistContext";
import VehicleListingCard from "@/components/vehicle/VehicleListingCard";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { FadeInSlide, VehicleCardSkeleton } from "@/components/motion/MotionPrimitives";

export default function FavoritesScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const columns = width >= 960 ? 3 : width >= 630 ? 2 : 1;
  const cardWidth = (Math.min(width, 1100) - 32 - (columns - 1) * 16) / columns;
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { items, loading, refreshWishlist } = useWishlist();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshWishlist();
    setRefreshing(false);
  };

  if (!authLoading && !isAuthenticated) {
    return (
      <AuthPromptCard
        eyebrow="SAVED WISHLIST"
        title="Sign in to view favorites"
        subtitle="Save vehicles across devices and get quick access whenever you're ready to test drive or book."
      />
    );
  }

  const validItems = items.filter((it) => Boolean(it.vehicle));

  return (
    <SafeAreaView className="flex-1 bg-[#F6F7F3]" edges={["left", "right"]}>
      <ScrollView
        contentContainerStyle={{ width: "100%", maxWidth: 1100, alignSelf: "center", padding: 16, paddingBottom: 36 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <FadeInSlide index={0} className="mb-4">
          <Text accessibilityRole="header" className="text-4xl font-extrabold text-market-ink tracking-tight">Saved vehicles</Text>
          <Text className="text-sm text-slate-500 mt-1">
            {validItems.length} saved vehicle{validItems.length === 1 ? "" : "s"}
          </Text>
        </FadeInSlide>

        {loading && !refreshing ? (
          <>
            <VehicleCardSkeleton />
            <VehicleCardSkeleton />
          </>
        ) : validItems.length === 0 ? (
          <EmptyState
            icon="heart-outline"
            title="Your garage is empty"
            description="Tap the heart icon on any car or bike to save it here."
            actionLabel="Browse Cars"
            onAction={() => router.push("/(drawer)/(tabs)/Cars")}
          />
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
            {validItems.map((it) => (
              <View key={it.id || it.vehicleId} style={{ width: cardWidth }}>
                <VehicleListingCard vehicle={it.vehicle!} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
