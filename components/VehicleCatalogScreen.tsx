import React, { useCallback, useEffect, useRef, useState } from "react";
import { openChatEntry } from "@/utils/chat-entry";
import { Keyboard, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import VehicleListingCard from "@/components/vehicle/VehicleListingCard";
import { VehicleSearchSummary } from "@/components/vehicle/VehicleSearchSummary";
import { Button } from "@/components/ui/Button";
import { ChoiceDialog, FilterButton, MarketAction, type MarketIcon } from "@/components/ui/MarketplaceControls";
import { EmptyState } from "@/components/ui/EmptyState";
import { VehicleCardSkeleton } from "@/components/motion/MotionPrimitives";
import { Market, MARKET_CITIES } from "@/constants/marketplace";
import { vehicleService } from "@/services/vehicle.service";
import { vehicleSpecsService } from "@/services/vehicle-specs.service";
import { NativePressable } from "@/components/ui/NativePressable";
import type { Vehicle, VehicleListFilters, VehicleListResult } from "@/types";

const ALL_CITIES = "All cities";
const ALL_BRANDS = "All brands";
const ALL_MODELS = "All models";
const ANY_FUEL = "Any fuel";
const ANY_TRANSMISSION = "Any transmission";
const cities = [ALL_CITIES, ...MARKET_CITIES];
const fuels = [ANY_FUEL, "Petrol", "Diesel", "Electric", "Hybrid", "CNG"];
const transmissions = [ANY_TRANSMISSION, "Manual", "Automatic", "CVT"];

const sorts: { key: NonNullable<VehicleListFilters["sortBy"]>; label: string }[] = [
  { key: "newest", label: "Newest first" },
  { key: "relevance", label: "Best match" },
  { key: "price_asc", label: "Lowest price" },
  { key: "price_desc", label: "Highest price" },
  { key: "km_asc", label: "Lowest mileage" },
];

const carPrices = [
  { label: "Any price" },
  { label: "Up to ₹5 lakh", max: 500000 },
  { label: "₹5–10 lakh", min: 500000, max: 1000000 },
  { label: "₹10–20 lakh", min: 1000000, max: 2000000 },
  { label: "₹20 lakh and above", min: 2000000 },
];

const bikePrices = [
  { label: "Any price" },
  { label: "Up to ₹1 lakh", max: 100000 },
  { label: "₹1–2 lakh", min: 100000, max: 200000 },
  { label: "₹2–5 lakh", min: 200000, max: 500000 },
  { label: "₹5 lakh and above", min: 500000 },
];

const advancedFilters = [
  { key: "minYear", label: "Year from", options: Array.from({ length: 30 }, (_, i) => String(new Date().getFullYear() - i)) },
  { key: "maxYear", label: "Year to", options: Array.from({ length: 30 }, (_, i) => String(new Date().getFullYear() - i)) },
  { key: "maxKm", label: "Odometer (km)", options: ["20000", "40000", "60000", "80000", "100000"] },
  { key: "bodyType", label: "Body type", options: ["Hatchback", "Sedan", "SUV", "MUV", "Coupe", "Convertible"] },
  { key: "maxOwners", label: "Owners max.", options: ["1", "2", "3", "4"] },
  { key: "minSeats", label: "Seats min.", options: ["4", "5", "6", "7", "8"] },
  { key: "color", label: "Colour", options: ["White", "Silver", "Grey", "Black", "Red", "Blue", "Brown", "Beige", "Green", "Orange", "Yellow"] },
  { key: "listedWithinDays", label: "Listed within", options: ["Today", "Last 7 days", "Last 30 days"] },
  { key: "registrationState", label: "Registration state", options: ["Andhra Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"] },
  { key: "accidentFree", label: "Accident history", options: ["Accident-free"] },
  { key: "floodFree", label: "Flood history", options: ["Flood-free"] },
  { key: "rcVerified", label: "Registration certificate", options: ["Verified"] },
  { key: "negotiable", label: "Price negotiability", options: ["Negotiable"] },
] as const;
type AdvancedFilter = typeof advancedFilters[number]["key"];

type PickerName = AdvancedFilter | "city" | "brand" | "model" | "price" | "fuel" | "transmission" | "sort";
type FilterGroup = {
  key: PickerName;
  label: string;
  title: string;
  icon: MarketIcon;
  options: readonly string[];
  current: string;
  select: (value: string) => void;
  notice?: string;
  retry?: () => void;
};

export function VehicleCatalogScreen({ vehicleType }: { vehicleType: "car" | "bike" }) {
  const router = useRouter();
  const params = useLocalSearchParams<{ search?: string; city?: string; brand?: string }>();
  const initialSearch = typeof params.search === "string" ? params.search : "";
  const initialCity = typeof params.city === "string" ? params.city : undefined;
  const initialBrand = typeof params.brand === "string" ? params.brand : undefined;
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = windowWidth - insets.left - insets.right;
  const wide = Platform.OS === "web" && width >= Market.mobileBreakpoint;
  const stackFilters = !wide && (fontScale > 1.35 || width < 300);
  const gutter = wide ? 40 : 16;
  const columns = width >= 1040 ? 3 : width >= 650 ? 2 : 1;
  const cardWidth = (Math.min(Market.maxWidth, width) - gutter * 2 - (columns - 1) * 16) / columns;
  const isCar = vehicleType === "car";
  const noun = isCar ? "cars" : "bikes";
  const prices = isCar ? carPrices : bikePrices;

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [searchResult, setSearchResult] = useState<VehicleListResult>();
  const [brands, setBrands] = useState<string[]>([]);
  const [brandsStatus, setBrandsStatus] = useState<"loading" | "ready" | "error">("loading");
  const [models, setModels] = useState<{ model: string; count: number }[]>([]);
  const [modelsStatus, setModelsStatus] = useState<"loading" | "ready" | "error">("ready");
  const [pending, setPending] = useState<"load" | "more" | "refresh" | null>("load");
  const [error, setError] = useState<"load" | "more" | null>(null);
  const [picker, setPicker] = useState<PickerName | null>(null);
  const [advanced, setAdvanced] = useState<Partial<Record<AdvancedFilter, string>>>({});
  const [grouped, setGrouped] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [city, setCity] = useState(initialCity);
  const [brand, setBrand] = useState(initialBrand);
  const [model, setModel] = useState("");
  const [fuel, setFuel] = useState(ANY_FUEL);
  const [transmission, setTransmission] = useState(ANY_TRANSMISSION);
  const [price, setPrice] = useState(prices[0].label);
  const [sort, setSort] = useState<string>();
  const chosenSort = sorts.find((item) => item.label === sort) ?? sorts[search ? 1 : 0];
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const catalogRequest = useRef(0);
  const brandRequest = useRef(0);
  const modelRequest = useRef(0);
  const queryInput = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    setQuery(initialSearch);
    setSearch(initialSearch);
    setCity(initialCity);
    setBrand(initialBrand);
    setModel("");
  }, [initialSearch, initialCity, initialBrand]);

  useEffect(() => {
    const timeout = setTimeout(() => setSearch(query.trim()), 300);
    return () => clearTimeout(timeout);
  }, [query]);

  const loadBrands = useCallback(async () => {
    const id = ++brandRequest.current;
    setBrandsStatus("loading");
    const result = await vehicleSpecsService.getBrands(vehicleType);
    if (id !== brandRequest.current) return;
    if (result.success && Array.isArray(result.data)) {
      setBrands([...new Set(result.data)].sort((a, b) => a.localeCompare(b)));
      setBrandsStatus("ready");
    } else {
      setBrandsStatus("error");
    }
  }, [vehicleType]);

  useEffect(() => {
    void loadBrands();
    return () => { brandRequest.current += 1; };
  }, [loadBrands]);

  const loadModels = useCallback(async () => {
    const id = ++modelRequest.current;
    setModels([]);
    if (!brand || brand === ALL_BRANDS) return;
    setModelsStatus("loading");
    const result = await vehicleService.getLiveModels(brand, vehicleType);
    if (id !== modelRequest.current) return;
    if (result.success && Array.isArray(result.data)) {
      setModels(result.data);
      setModelsStatus("ready");
    } else {
      setModelsStatus("error");
    }
  }, [brand, vehicleType]);

  useEffect(() => {
    void loadModels();
    return () => { modelRequest.current += 1; };
  }, [loadModels]);

  const fetchVehicles = useCallback(async (targetPage = 1, mode: "load" | "more" | "refresh" = "load") => {
    const request = ++catalogRequest.current;
    setError(null);
    setPending(mode);
    const range = prices.find((item) => item.label === price);
    const result = await vehicleService.getVehicles({
      vehicleType,
      search: search || undefined,
      city: city === ALL_CITIES ? (search ? "" : undefined) : city,
      brand: brand === ALL_BRANDS ? (search ? "" : undefined) : brand,
      model: model || undefined,
      fuelType: fuel === ANY_FUEL ? undefined : fuel.toLowerCase(),
      transmission: transmission === ANY_TRANSMISSION ? undefined : transmission.toLowerCase(),
      minPrice: range?.min,
      maxPrice: range?.max,
      minYear: advanced.minYear ? Number(advanced.minYear) : undefined,
      maxYear: advanced.maxYear ? Number(advanced.maxYear) : undefined,
      maxKm: advanced.maxKm ? Number(advanced.maxKm) : undefined,
      maxOwners: advanced.maxOwners ? Number(advanced.maxOwners) : undefined,
      minSeats: isCar && advanced.minSeats ? Number(advanced.minSeats) : undefined,
      bodyType: isCar ? advanced.bodyType?.toLowerCase() || undefined : undefined,
      color: advanced.color,
      listedWithinDays: advanced.listedWithinDays === "Today" ? 1
        : advanced.listedWithinDays === "Last 7 days" ? 7
        : advanced.listedWithinDays === "Last 30 days" ? 30 : undefined,
      registrationState: advanced.registrationState,
      accidentFree: Boolean(advanced.accidentFree),
      floodFree: Boolean(advanced.floodFree),
      rcVerified: Boolean(advanced.rcVerified),
      negotiable: Boolean(advanced.negotiable),
      sortBy: chosenSort.key,
      page: targetPage,
      limit: 12,
    }, { checkRelevance: true, grouped });
    if (request !== catalogRequest.current) return;

    if (result.success && result.data) {
      const { items, total, totalPages } = result.data;
      setVehicles((previous) => mode === "more"
        ? [...new Map([...previous, ...items].map((vehicle) => [vehicle.id, vehicle])).values()]
        : items);
      setSearchResult(result.data);
      setTotal(total);
      setTotalPages(totalPages);
      setPage(targetPage);
    } else {
      setError(mode === "more" ? "more" : "load");
      if (mode !== "more") {
        setVehicles([]);
        setSearchResult(undefined);
      }
    }
    setPending(null);
  }, [advanced, brand, chosenSort.key, city, fuel, grouped, isCar, model, price, prices, search, transmission, vehicleType]);

  useEffect(() => {
    void fetchVehicles();
    return () => { catalogRequest.current += 1; };
  }, [fetchVehicles]);

  const clearFilters = () => {
    setQuery("");
    setSearch("");
    setCity(undefined);
    setBrand(undefined);
    setModel("");
    setFuel(ANY_FUEL);
    setTransmission(ANY_TRANSMISSION);
    setPrice(prices[0].label);
    setSort(undefined);
    setAdvanced({});
  };

  const needsVehicleDetails = pending !== "load" && Boolean(searchResult?.needsVehicleDetails);
  const understood = pending !== "load" && search && !needsVehicleDetails ? (searchResult?.search?.understood ?? searchResult?.interpretedFilters ?? searchResult?.appliedFilters) : undefined;
  const shownCity = city ?? understood?.city ?? ALL_CITIES;
  const shownBrand = brand ?? understood?.brand ?? ALL_BRANDS;
  const modelLabels = models.map((item) => `${item.model} (${item.count})`);
  const filterGroups: FilterGroup[] = [
    { key: "city", label: "City", title: "Choose a city", icon: "location-outline", options: [...new Set([...cities, shownCity])], current: shownCity, select: (value) => setCity(value === ALL_CITIES && !search ? undefined : value) },
    {
      key: "brand", label: "Brand", title: "Choose a brand", icon: "pricetag-outline", options: [...new Set([ALL_BRANDS, ...brands, shownBrand])],
      current: shownBrand, select: (value) => { if (brand !== value) { setModel(""); setBrand(value === ALL_BRANDS && !search ? undefined : value); } },
      notice: brandsStatus === "loading" ? "Loading brands…" : brandsStatus === "error" ? "Couldn’t load brands." : undefined,
      retry: brandsStatus === "error" ? () => void loadBrands() : undefined,
    },
    { key: "price", label: "Price", title: "Choose a price range", icon: "cash-outline", options: prices.map((item) => item.label), current: price, select: setPrice },
  ];
  if (brand && brand !== ALL_BRANDS) {
    filterGroups.splice(2, 0, {
      key: "model", label: "Model", title: "Choose a model", icon: "car-sport-outline", options: [ALL_MODELS, ...modelLabels],
      current: modelLabels[models.findIndex((item) => item.model === model)] || ALL_MODELS,
      select: (value) => setModel(models[modelLabels.indexOf(value)]?.model || ""),
      notice: modelsStatus === "loading" ? "Loading models…" : modelsStatus === "error" ? "Couldn’t load models." : models.length === 0 ? "No models are in stock for this brand." : undefined,
      retry: modelsStatus === "error" ? () => void loadModels() : undefined,
    });
  }
  if (expanded) {
    filterGroups.push(
      { key: "fuel", label: "Fuel", title: "Choose a fuel type", icon: "flash-outline", options: fuels, current: fuel, select: setFuel },
      { key: "transmission", label: "Transmission", title: "Choose a transmission", icon: "settings-outline", options: transmissions, current: transmission, select: setTransmission },
    );
    for (const filter of advancedFilters) {
      if (!isCar && (filter.key === "bodyType" || filter.key === "minSeats")) continue;
      const options: readonly string[] = filter.options;
      filterGroups.push({
        key: filter.key, label: filter.label, title: filter.label, icon: "options-outline",
        options: ["Any", ...options.filter((value) =>
          (filter.key !== "maxYear" || !advanced.minYear || Number(value) >= Number(advanced.minYear))
          && (filter.key !== "minYear" || !advanced.maxYear || Number(value) <= Number(advanced.maxYear)))],
        current: advanced[filter.key] || "Any",
        select: (value) => setAdvanced((previous) => ({ ...previous, [filter.key]: value === "Any" ? undefined : value })),
      });
    }
  }
  const sortGroup: FilterGroup = { key: "sort", label: "Sort", title: "Sort listings", icon: "swap-vertical-outline", options: sorts.map((item) => item.label), current: chosenSort.label, select: setSort };
  const currentGroup = [...filterGroups, sortGroup].find((item) => item.key === picker);
  const filtersActive = Boolean(search || (city && city !== ALL_CITIES) || (brand && brand !== ALL_BRANDS) || model || fuel !== ANY_FUEL || transmission !== ANY_TRANSMISSION || price !== prices[0].label || sort || Object.values(advanced).some(Boolean));
  const moreCount = Number(fuel !== ANY_FUEL) + Number(transmission !== ANY_TRANSMISSION) + Object.values(advanced).filter(Boolean).length;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: Market.canvas, marginLeft: insets.left, marginRight: insets.right }}
      contentContainerStyle={{ width: "100%", maxWidth: Market.maxWidth, alignSelf: "center", paddingHorizontal: gutter, paddingTop: wide ? 36 : 14, paddingBottom: wide ? 44 : 24 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={pending === "refresh"} onRefresh={() => void fetchVehicles(1, "refresh")} />}
    >
      <View style={{ marginBottom: wide ? 22 : 12 }}>
        <Text accessibilityRole="header" style={{ color: Market.ink, fontSize: wide ? 49 : 29, letterSpacing: wide ? -1.7 : -0.7, fontWeight: "800" }}>{isCar ? "Used cars" : "Used bikes"}</Text>
        <Text style={{ color: Market.muted, marginTop: 5, fontSize: wide ? 15 : 14, lineHeight: wide ? 22 : 20 }}>Compare listings by model, location and price.</Text>
        <View style={{ alignSelf: "flex-start", marginTop: 10 }}>
          <Button title="Ask the buyer agent" variant="secondary" size="sm" onPress={() => void openChatEntry(router.push, "buy")} />
        </View>
      </View>

      <View style={[styles.filters, { padding: wide ? 18 : 8 }]}>
        <View style={[styles.searchField, { borderColor: Market.line }]}>
          {wide ? <Ionicons aria-hidden name="search-outline" size={21} color={Market.green} /> : null}
          <TextInput
            ref={queryInput}
            accessibilityLabel={`Search ${noun}`}
            placeholder={wide ? `Describe the ${noun} you’re looking for` : "Make, model, or features"}
            placeholderTextColor={Market.muted}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => setSearch(query.trim())}
            returnKeyType="search"
            style={{ minWidth: 0, flex: 1, minHeight: 48, color: Market.ink, fontSize: wide ? 14 : 16 }}
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => { setQuery(""); setSearch(""); }} style={styles.clear}>
              <Ionicons aria-hidden name="close" size={20} color={Market.muted} />
            </Pressable>
          ) : null}
          {!wide ? (
            <NativePressable accessibilityRole="button" accessibilityLabel="Search" onPress={() => { setSearch(query.trim()); Keyboard.dismiss(); }}
              style={({ pressed }) => [styles.searchButton, pressed && { opacity: 0.75 }]}
            >
              <Ionicons aria-hidden allowFontScaling={false} name="search-outline" size={20} color={Market.surface} />
            </NativePressable>
          ) : null}
        </View>
        <View style={styles.filterRow}>
          {filterGroups.map((filter) => (
            <View key={filter.key} style={{ flexBasis: wide ? 142 : stackFilters ? "100%" : "45%", flexGrow: 1, minWidth: 0 }}>
              <FilterButton label={filter.label} icon={filter.icon} value={advancedFilters.some(({ key }) => key === filter.key) ? filter.current === "Any" ? filter.label : `${filter.label}: ${filter.current}` : filter.current} onPress={() => setPicker(filter.key)} />
            </View>
          ))}
          <NativePressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded((value) => !value)}
            style={({ pressed }) => [styles.moreFilters, { flexBasis: wide ? 142 : stackFilters ? "100%" : "45%", backgroundColor: pressed || expanded ? Market.light : Market.surface }]}
          >
            <Ionicons aria-hidden name="options-outline" size={18} color={Market.green} />
            <Text style={{ color: Market.ink, fontWeight: "700", fontSize: 13 }}>{expanded ? "Fewer filters" : `More filters${moreCount ? ` (${moreCount})` : ""}`}</Text>
          </NativePressable>
        </View>
        {filtersActive ? <MarketAction label="Clear filters" icon="close" onPress={clearFilters} /> : null}
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        <Button title="By model" variant={grouped ? "primary" : "secondary"} onPress={() => setGrouped(true)} />
        <Button title="All listings" variant={grouped ? "secondary" : "primary"} onPress={() => setGrouped(false)} />
      </View>
      <View style={[styles.resultsHeader, !wide && { marginTop: 12 }]}>
        <Text accessibilityLiveRegion="polite" style={{ color: Market.ink, flex: 1, fontSize: 16, fontWeight: "800" }}>
          {pending === "load" ? "Loading listings…" : error === "load" ? "Listings unavailable" : needsVehicleDetails ? "Add a vehicle detail to continue." : `${total.toLocaleString("en-IN")} ${grouped ? total === 1 ? "model" : "models" : total === 1 ? "listing" : "listings"}`}
        </Text>
        <View style={{ width: wide ? 196 : "50%" }}>
          <FilterButton label={sortGroup.label} icon={sortGroup.icon} value={chosenSort.label} onPress={() => setPicker("sort")} />
        </View>
      </View>

      {pending !== "load" && search && searchResult ? <VehicleSearchSummary result={searchResult} /> : null}
      {pending === "load" ? (
        <View style={styles.grid}>
          {Array.from({ length: columns }, (_, index) => (
            <View key={index} style={{ width: cardWidth }}><VehicleCardSkeleton /></View>
          ))}
        </View>
      ) : error === "load" ? (
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load listings" description="Check your connection and try again." actionLabel="Retry" onAction={() => void fetchVehicles()} />
      ) : needsVehicleDetails ? (
        <EmptyState icon="search-outline" title="Try a vehicle search"
          description="Describe a car or bike. Include a make, model, city, budget, or feature, such as “automatic under ₹8 lakh”."
          actionLabel="Edit search" onAction={() => queryInput.current?.focus()} />
      ) : vehicles.length === 0 ? (
        <EmptyState
          icon={isCar ? "car-sport-outline" : "bicycle-outline"}
          title={filtersActive ? `No ${noun} match your filters` : `No ${noun} available right now`}
          description={filtersActive ? "Try clearing a filter or changing your search." : undefined}
          actionLabel={filtersActive ? "Clear filters" : "Sell a vehicle"}
          onAction={filtersActive ? clearFilters : () => router.push("/Sell")}
        />
      ) : (
        <>
          <View style={styles.grid}>
            {vehicles.map((vehicle) => <View key={vehicle.id} style={{ width: cardWidth }}><VehicleListingCard vehicle={vehicle} showMatch={filtersActive} />{grouped && (vehicle.offerCount ?? 0) > 1 ? <Text style={{ color: Market.muted, marginTop: 5 }}>{vehicle.offerCount} seller offers</Text> : null}</View>)}
          </View>
          {page < totalPages ? (
            <View style={{ alignSelf: "center", alignItems: "center", gap: 8, marginTop: 20 }}>
              {error === "more" ? <Text accessibilityLiveRegion="polite" style={{ color: Market.muted }}>Couldn’t load the next page.</Text> : null}
              <Button title={error === "more" ? "Retry loading more" : "Load more listings"} variant="secondary"
                loading={pending === "more"} disabled={pending === "refresh"}
                onPress={() => void fetchVehicles(page + 1, "more")}
              />
            </View>
          ) : null}
        </>
      )}

      {currentGroup ? (
        <ChoiceDialog
          title={currentGroup.title} options={currentGroup.options} selected={currentGroup.current}
          notice={currentGroup.notice} onRetry={currentGroup.retry}
          onSelect={(value) => { currentGroup.select(value); setPicker(null); }} onClose={() => setPicker(null)}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  filters: { borderWidth: 1, borderColor: Market.line, borderRadius: 16, gap: 10, backgroundColor: Market.surface },
  searchField: { minHeight: 50, flexDirection: "row", gap: 9, paddingLeft: 12, paddingRight: 4, alignItems: "center", borderRadius: 10, borderWidth: 1 },
  searchButton: { width: 44, height: 44, flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: Market.forest },
  clear: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  moreFilters: { flexGrow: 1, minHeight: 50, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: Market.line, borderRadius: 10 },
  resultsHeader: { flexDirection: "row", alignItems: "center", gap: 12, justifyContent: "space-between", marginTop: 22, marginBottom: 13 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
});
