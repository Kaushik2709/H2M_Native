import {IntroActive} from "@/components/motion/OpeningIntro";
import {Button} from "@/components/ui/Button";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { chatEntry } from "@/utils/chat-entry";
import { Keyboard, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import VehicleListingCard from "@/components/vehicle/VehicleListingCard";
import { VehicleSearchSummary } from "@/components/vehicle/VehicleSearchSummary";
import { ChoiceDialog, FilterButton, MarketAction } from "@/components/ui/MarketplaceControls";
import { VehicleCard } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { FadeInSlide, VehicleCardSkeleton } from "@/components/motion/MotionPrimitives";
import { Market, MARKET_CITIES } from "@/constants/marketplace";
import { vehicleService } from "@/services/vehicle.service";
import { vehicleSpecsService } from "@/services/vehicle-specs.service";
import { auctionService } from "@/services/auction.service";
import type { Auction, VehicleListResult, VehicleType } from "@/types";
import { NativePressable } from "@/components/ui/NativePressable";
import { formatTimeLeft } from "@/utils/formatters";

const DESKTOP_LIMIT = 6;
const MOBILE_LIMIT = 4;
const ALL_CITIES = "All cities";
const ALL_BRANDS = "All brands";
const cityOptions = [ALL_CITIES, ...MARKET_CITIES];
const vehicleTypes = [
  { type: "car", label: "Cars", icon: "car-sport-outline" },
  { type: "bike", label: "Bikes", icon: "bicycle-outline" },
] as const;
const heroPhoto = require("@/assets/images/marketplace-hero.webp");

export default function HomeScreen() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const availableWidth = width - insets.left - insets.right;
  const wide = Platform.OS === "web" && availableWidth >= Market.mobileBreakpoint;
  const gutter = wide ? 40 : availableWidth < 360 ? 12 : 16;
  const columns = availableWidth >= 1040 ? 3 : availableWidth >= 650 ? 2 : 1;
  const cardWidth = (Math.min(Market.maxWidth, availableWidth) - gutter * 2 - (columns - 1) * 16) / columns;
  const listingLimit = wide ? DESKTOP_LIMIT : MOBILE_LIMIT;
  const stackFilters = !wide && (availableWidth < 300 || fontScale > 1.35);
  const intro=React.useContext(IntroActive);
  const heroSize=wide?60:Math.min(48,availableWidth*.118);

  const [chosenType, setChosenType] = useState<VehicleType>();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [city, setCity] = useState<string>();
  const [brand, setBrand] = useState<string>();
  const [picker, setPicker] = useState<"city" | "brand" | null>(null);
  const [brandOptions, setBrandOptions] = useState<Partial<Record<VehicleType, string[]>>>({});
  const [brandsStatus, setBrandsStatus] = useState<"loading" | "ready" | "error">("loading");
  const [result, setResult] = useState<VehicleListResult>();
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [loadingVehicles, setLoadingVehicles] = useState(true);
  const [vehicleError, setVehicleError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const listingsRequest = useRef(0);
  const brandRequest = useRef(0);
  const auctionRequest = useRef(0);
  const queryInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const needsVehicleDetails = !loadingVehicles && Boolean(result?.needsVehicleDetails);
  const understood = !loadingVehicles && search && !needsVehicleDetails ? (result?.search?.understood ?? result?.interpretedFilters ?? result?.appliedFilters) : undefined;
  const inferredType = understood?.vehicleType;
  const type = chosenType ?? (inferredType === "bike" ? "bike" : "car");
  const requestType = chosenType ?? (search ? undefined : "car");
  const brands = brandOptions[type];

  const loadBrands = useCallback(async () => {
    const request = ++brandRequest.current;
    setBrandsStatus("loading");
    const response = await vehicleSpecsService.getBrands(type);
    if (request !== brandRequest.current) return;
    if (response.success && Array.isArray(response.data)) {
      const options = [...new Set(response.data)].sort((a, b) => a.localeCompare(b));
      setBrandOptions((previous) => ({ ...previous, [type]: options }));
      setBrandsStatus("ready");
    } else {
      setBrandsStatus("error");
    }
  }, [type]);

  const loadVehicles = useCallback(async () => {
    const request = ++listingsRequest.current;
    setLoadingVehicles(true);
    setVehicleError(false);
    const response = await vehicleService.getVehicles({
      vehicleType: requestType,
      search: search || undefined,
      city: city === ALL_CITIES ? (search ? "" : undefined) : city,
      brand: brand === ALL_BRANDS ? (search ? "" : undefined) : brand,
      sortBy: search ? "relevance" : "newest",
      page: 1,
      limit: listingLimit,
    }, { checkRelevance: true });
    if (request !== listingsRequest.current) return;
    if (response.success && response.data) {
      setResult(response.data);
    } else {
      setResult(undefined);
      setVehicleError(true);
    }
    setLoadingVehicles(false);
  }, [brand, city, listingLimit, requestType, search]);

  const loadAuctions = useCallback(async () => {
    const request = ++auctionRequest.current;
    const response = await auctionService.getAuctions({ status: "live", limit: DESKTOP_LIMIT });
    if (request === auctionRequest.current) {
      setAuctions(response.success && Array.isArray(response.data) ? response.data.filter((auction) => Boolean(auction.vehicle)) : []);
    }
  }, []);

  useEffect(() => {
    void loadVehicles();
    return () => { listingsRequest.current += 1; };
  }, [loadVehicles]);

  useEffect(() => {
    return () => { brandRequest.current += 1; };
  }, []);

  useEffect(() => {
    if (!wide) return;
    void loadAuctions();
    return () => { auctionRequest.current += 1; };
  }, [loadAuctions, wide]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadVehicles(), brands ? loadBrands() : null, wide ? loadAuctions() : null]);
    setRefreshing(false);
  };

  const selectType = (choice: typeof type) => {
    setChosenType(choice);
    if (choice === type) return;
    listingsRequest.current += 1;
    brandRequest.current += 1;
    setLoadingVehicles(true);
    setVehicleError(false);
    setBrand(undefined);
    setQuery("");
    setSearch("");
  };

  const showBrands = () => {
    setPicker("brand");
    if (brands) setBrandsStatus("ready");
    else void loadBrands();
  };

  const resetFilters = () => {
    setCity(undefined);
    setBrand(undefined);
    setQuery("");
    setSearch("");
  };

  const showCatalog = () => router.push({
    pathname: type === "car" ? "/Cars" : "/Bikes",
    params: {
      ...(search ? { search } : {}),
      ...(city ? { city } : {}),
      ...(brand ? { brand } : {}),
    },
  });
  const noun = type === "car" ? "cars" : "bikes";
  const hasFilters = Boolean(search || (city && city !== ALL_CITIES) || (brand && brand !== ALL_BRANDS));
  const vehicles = result?.items ?? [];
  const total = result?.total ?? 0;
  const shownCity = city ?? understood?.city ?? ALL_CITIES;
  const shownBrand = brand ?? understood?.brand ?? ALL_BRANDS;

  return (
    <ScrollView
      keyboardDismissMode="on-drag"
      style={{ flex: 1, backgroundColor: Market.canvas, marginLeft: insets.left, marginRight: insets.right }}
      contentContainerStyle={{ width: "100%", maxWidth: Market.maxWidth, alignSelf: "center", paddingHorizontal: gutter, paddingTop: wide ? 28 : 12, paddingBottom: wide ? 44 : 24 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
    >
      {!intro && (
        <FadeInSlide
          duration={520}
          offsetY={24}
          style={{
            flexDirection: wide ? "row" : "column",
            alignItems: "center",
            paddingVertical: wide ? 40 : 71,
            gap: 24,
          }}
        >
          <View style={{ width: wide ? "48%" : "100%", gap: 24, alignItems: "flex-start" }}>
            <View className="flex-row items-center gap-2">
              <View className="w-2 h-2 rounded-full bg-market-wa-strong" />
              <Text
                style={{
                  fontFamily: "Inter_600SemiBold",
                  fontSize: 12,
                  letterSpacing: 2.2,
                  color: Market.primaryStrong,
                }}
              >
                A CALMER WAY TO BUY USED
              </Text>
            </View>
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: "InterTight_600SemiBold",
                color: Market.ink,
                fontSize: heroSize,
                lineHeight: heroSize,
                letterSpacing: -heroSize * 0.048,
              }}
            >
              Find the right car. Just say what you need.
            </Text>
            <Text style={{ fontFamily: "Inter_400Regular", fontSize: 18, lineHeight: 31, color: Market.muted }}>
              Hand2Mart pairs a live vehicle catalog with an in-app agent, so you can search, compare and close
              without the usual noise.
            </Text>
            <View style={{ gap: 12, alignItems: "flex-start", marginTop: 12 }}>
              <Button
                title="Ask the buyer agent"
                variant="wa"
                leftIcon="chatbubble-outline"
                onPress={() => router.push(chatEntry("buy"))}
              />
              <Button title="Browse every car" variant="outline" onPress={() => router.push("/Cars")} />
            </View>
          </View>
          {wide && (
            <Image
              source={heroPhoto}
              accessible={false}
              style={{ flex: 1, height: 400, borderRadius: 24 }}
              contentFit="cover"
            />
          )}
        </FadeInSlide>
      )}
      <FadeInSlide
        index={1}
        key={String(intro)}
        style={{
          backgroundColor: Market.primary,
          padding: 20,
          marginHorizontal: wide ? 0 : -gutter,
          borderRadius: wide ? 24 : 0,
          gap: 14,
        }}
      >
        <Text className="text-white font-semibold tracking-widest text-xs">TRY A NATURAL SEARCH</Text>
        <View style={[styles.searchPanel, { padding: width < 360 ? 6 : 12 }]}>
          <View style={[styles.typeRow, wide && styles.desktopTypeRow]}>
            {vehicleTypes.map(({ type: choice, label, icon }) => {
              const selected = choice === type;
              return (
                <NativePressable
                  key={choice}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                  aria-pressed={selected}
                  onPress={() => selectType(choice)}
                  style={({ pressed }) => [
                    styles.typeButton,
                    !wide && styles.mobileTypeButton,
                    selected && styles.selectedType,
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <Ionicons
                    aria-hidden
                    allowFontScaling={false}
                    name={icon}
                    size={19}
                    color={selected ? Market.surface : Market.muted}
                  />
                  <Text
                    style={{
                      color: selected ? Market.surface : Market.ink,
                      fontSize: 14,
                      fontWeight: selected ? "800" : "600",
                    }}
                  >
                    {label}
                  </Text>
                </NativePressable>
              );
            })}
          </View>
          <View style={{ gap: 8, flexDirection: wide ? "row" : "column" }}>
            <View style={[styles.searchRow, wide && { flex: 2 }]}>
              <View style={styles.searchField}>
                {wide ? (
                  <Ionicons
                    aria-hidden
                    allowFontScaling={false}
                    name="search-outline"
                    size={19}
                    color={Market.green}
                  />
                ) : null}
                <TextInput
                  ref={queryInput}
                  style={[styles.searchInput, !wide && styles.mobileSearchInput]}
                  accessibilityLabel={`Search ${noun}`}
                  placeholder={wide ? `Describe the ${noun} you’re looking for` : "Make, model, or features"}
                  placeholderTextColor={Market.muted}
                  value={query}
                  onChangeText={setQuery}
                  onSubmitEditing={() => setSearch(query.trim())}
                  returnKeyType="search"
                />
                {query || search ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    onPress={() => {
                      setQuery("");
                      setSearch("");
                    }}
                    style={styles.clearSearch}
                  >
                    <Ionicons aria-hidden allowFontScaling={false} name="close" size={19} color={Market.muted} />
                  </Pressable>
                ) : null}
              </View>
            </View>
            <View
              style={{ flexDirection: stackFilters ? "column" : "row", gap: 8, ...(wide ? { flex: 2 } : {}) }}
            >
              <FilterButton
                icon="location-outline"
                label="Filter by city"
                value={shownCity}
                onPress={() => setPicker("city")}
              />
              <FilterButton
                icon="pricetag-outline"
                label="Filter by brand"
                value={shownBrand}
                onPress={showBrands}
              />
            </View>
            <Button
              title="Search"
              variant="glow"
              leftIcon="search-outline"
              onPress={() => {
                setSearch(query.trim());
                Keyboard.dismiss();
              }}
            />
          </View>
        </View>
      </FadeInSlide>
      <FadeInSlide index={2} key={"help" + intro}>
        <Button title="How it works" variant="ghost" onPress={() => router.push("/agents")} />
      </FadeInSlide>

      <View style={{ marginTop: wide ? 34 : 16 }}>
        <View style={[styles.sectionHeading, stackFilters && styles.stackedHeading]}>
          <View style={{ flexShrink: 1 }}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { fontSize: wide ? 35 : 23 }]}>{hasFilters ? `Matching ${noun}` : `Latest ${noun}`}</Text>
            <Text accessibilityLiveRegion="polite" style={styles.sectionDescription}>
              {loadingVehicles ? "Loading listings…" : vehicleError ? "Listings are temporarily unavailable." : needsVehicleDetails ? "Add a vehicle detail to continue." : `${total.toLocaleString("en-IN")} ${total === 1 ? "listing" : "listings"}${city && city !== ALL_CITIES ? ` in ${city}` : ""}`}
            </Text>
          </View>
          {!needsVehicleDetails ? <MarketAction label={`View all ${noun}`} icon="arrow-forward" onPress={showCatalog} /> : null}
        </View>
        {!loadingVehicles && search && result ? <VehicleSearchSummary result={result} /> : null}
        {loadingVehicles ? (wide ? (
          <View style={styles.grid}>
            {Array.from({ length: columns }, (_, index) => (
              <View key={index} style={{ width: cardWidth }}><VehicleCardSkeleton /></View>
            ))}
          </View>
        ) : <View aria-hidden style={styles.listingPlaceholder} />) : vehicleError ? (
          <EmptyState icon="cloud-offline-outline" title="Couldn’t load listings" description="Check your connection and try again." actionLabel="Retry" onAction={() => void loadVehicles()} />
        ) : needsVehicleDetails ? (
          <EmptyState icon="search-outline" title="Try a vehicle search"
            description="Describe a car or bike. Include a make, model, city, budget, or feature, such as “automatic under ₹8 lakh”."
            actionLabel="Edit search" onAction={() => queryInput.current?.focus()} />
        ) : vehicles.length === 0 ? (
          <EmptyState
            icon={type === "car" ? "car-sport-outline" : "bicycle-outline"}
            title={hasFilters ? `No ${noun} match your search` : `No ${noun} available right now`}
            description={hasFilters ? "Try another city, brand, or model." : undefined}
            actionLabel={hasFilters ? "Clear filters" : type === "car" ? "Browse bikes" : "Browse cars"}
            onAction={hasFilters ? resetFilters : () => router.push(type === "car" ? "/Bikes" : "/Cars")}
          />
        ) : (
          <>
            {hasFilters ? <MarketAction label="Clear filters" icon="close" onPress={resetFilters} /> : null}
            <View style={styles.grid}>
              {vehicles.map((vehicle) => <View key={vehicle.id} style={{ width: cardWidth }}><VehicleListingCard vehicle={vehicle} showMatch={hasFilters} /></View>)}
            </View>
          </>
        )}
      </View>

      <View style={[styles.auctionPanel, { marginTop: wide ? 34 : 26, padding: wide ? 24 : 16 }]}>
        <View style={[styles.sectionHeading, stackFilters && styles.stackedHeading]}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { fontSize: wide ? 28 : 22 }]}>{wide && auctions.length ? "Live auctions" : "Vehicle auctions"}</Text>
            <Text style={styles.sectionDescription}>See available auctions and follow bidding.</Text>
          </View>
          <MarketAction label="View auctions" icon="arrow-forward" onPress={() => router.push("/Auction")} />
        </View>
        {wide && auctions.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {auctions.map((auction) => {
              const vehicle = auction.vehicle;
              if (!vehicle) return null;
              return (
                <VehicleCard
                  key={auction.id} id={auction.id} compact isAuction auctionStatus={formatTimeLeft(auction.endTime)}
                  title={vehicle.title} price={auction.currentBid || auction.startingPrice} year={vehicle.year}
                  fuelType={vehicle.fuelType || ""} transmission={vehicle.transmission || ""} location={vehicle.city}
                  images={vehicle.images || []} onPress={() => router.push({ pathname: "/auction/[id]", params: { id: auction.id } })}
                />
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {picker === "city" ? (
        <ChoiceDialog title="Choose a city" options={[...new Set([...cityOptions, shownCity])]} selected={shownCity} onSelect={(value) => { setCity(value === ALL_CITIES && !search ? undefined : value); setPicker(null); }} onClose={() => setPicker(null)} />
      ) : null}
      {picker === "brand" ? (
        <ChoiceDialog
          title="Choose a brand" options={[...new Set([ALL_BRANDS, ...(brands ?? []), shownBrand])]} selected={shownBrand}
          onSelect={(value) => { setBrand(value === ALL_BRANDS && !search ? undefined : value); setPicker(null); }} onClose={() => setPicker(null)}
          notice={brandsStatus === "loading" ? "Loading brands…" : brandsStatus === "error" ? "Couldn’t load brands." : undefined}
          onRetry={brandsStatus === "error" ? () => void loadBrands() : undefined}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  searchPanel: { borderWidth: 1, borderColor: Market.line, borderRadius: 16, backgroundColor: Market.surface },
  typeRow: { flexDirection: "row", gap: 4, marginBottom: 8, padding: 4, borderRadius: 12, backgroundColor: Market.canvas },
  desktopTypeRow: { alignSelf: "flex-start" },
  typeButton: { minHeight: 44, minWidth: 0, flexDirection: "row", justifyContent: "center", alignItems: "center", paddingHorizontal: 12, paddingVertical: 6, gap: 7, borderRadius: 9 },
  mobileTypeButton: { flex: 1 },
  selectedType: { backgroundColor: Market.ink },
  searchRow: { flexDirection: "row", gap: 8, minWidth: 0 },
  searchField: { flex: 1, minHeight: 50, minWidth: 0, paddingLeft: 12, gap: 9, borderWidth: 1, borderColor: Market.line, borderRadius: 10, flexDirection: "row", alignItems: "center" },
  searchInput: { minWidth: 0, flex: 1, minHeight: 48, paddingVertical: 8, paddingRight: 8, color: Market.ink, fontSize: 14 },
  clearSearch: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  mobileSearchInput: { fontSize: 16, paddingRight: 0 },
  stackedHeading: { flexDirection: "column", alignItems: "flex-start", gap: 0 },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14 },
  sectionTitle: { color: Market.ink, fontFamily:"InterTight_700Bold", letterSpacing: -0.9 },
  sectionDescription: { color: Market.muted, fontSize: 14, lineHeight: 20, marginTop: 3 },
  listingPlaceholder: { height: 182, borderRadius: 16, backgroundColor: Market.light },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  auctionPanel: { backgroundColor: Market.light, borderRadius: 16, borderWidth: 1, borderColor: Market.line },
});
