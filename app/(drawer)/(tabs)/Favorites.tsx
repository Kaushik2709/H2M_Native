import React, { useState } from "react";
import { RefreshControl, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { useWishlist } from "@/contexts/WishlistContext";
import VehicleListingCard from "@/components/vehicle/VehicleListingCard";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { AnimatedSegmentedControl, FadeInSlide, VehicleCardSkeleton } from "@/components/motion/MotionPrimitives";

export default function FavoritesScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const columns = width >= 960 ? 3 : width >= 630 ? 2 : 1;
  const cardWidth = (Math.min(width, 1100) - 32 - (columns - 1) * 16) / columns;
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { items, loading, refreshWishlist } = useWishlist();
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [type, setType] = useState<"all" | "car" | "bike">("all");
  const [sort, setSort] = useState<"newest" | "oldest" | "priceLow" | "priceHigh" | "name">("newest");
  const [layout, setLayout] = useState<"grid" | "list">("grid");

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

  const term = search.trim().toLowerCase();
  const validItems = items.flatMap((item) => item.vehicle ? [{ ...item, vehicle: item.vehicle }] : []);
  const visibleItems = validItems.filter(({ vehicle }) =>
    (type === "all" || vehicle.vehicleType === type) &&
    [vehicle.title, vehicle.brand, vehicle.model, vehicle.city].some((value) => value?.toLowerCase().includes(term))
  ).sort((a, b) => {
    if (sort === "priceLow") return Number(a.vehicle.price) - Number(b.vehicle.price);
    if (sort === "priceHigh") return Number(b.vehicle.price) - Number(a.vehicle.price);
    if (sort === "name") return a.vehicle.title.localeCompare(b.vehicle.title);
    const date = (item: typeof a) => Date.parse(item.createdAt || "") || 0;
    return sort === "oldest" ? date(a) - date(b) : date(b) - date(a);
  });

  return (
    <SafeAreaView className="flex-1 bg-market-canvas" edges={["left", "right"]}>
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

        {validItems.length > 0 ? (
          <View className="gap-2 mb-4">
            <TextInput accessibilityLabel="Search saved vehicles" value={search} onChangeText={setSearch} placeholder="Search saved vehicles"
              className="bg-white border border-market-line rounded-xl px-4 py-3 text-market-ink" />
            <AnimatedSegmentedControl value={type} onChange={setType} options={[
              { value: "all", label: "All" }, { value: "car", label: "Cars" }, { value: "bike", label: "Bikes" },
            ]} />
            <AnimatedSegmentedControl value={sort} onChange={setSort} options={[
              { value: "newest", label: "Newest" }, { value: "oldest", label: "Oldest" },
              { value: "priceLow", label: "Price ↑" }, { value: "priceHigh", label: "Price ↓" }, { value: "name", label: "A–Z" },
            ]} />
            <AnimatedSegmentedControl value={layout} onChange={setLayout} options={[
              { value: "grid", label: "Grid" }, { value: "list", label: "List" },
            ]} />
          </View>
        ) : null}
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
        ) : visibleItems.length === 0 ? (
          <EmptyState icon="search-outline" title="No matching saved vehicles" />
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
            {visibleItems.map((it) => (
              <View key={it.id || it.vehicleId} style={{ width: layout === "grid" ? cardWidth : "100%" }}>
                <VehicleListingCard vehicle={it.vehicle} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
