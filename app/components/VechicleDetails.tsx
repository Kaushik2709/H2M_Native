import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useWindowDimensions,
  Linking,
  Platform,
  Share,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { vehicleService } from "@/services/vehicle.service";
import { bookingService } from "@/services/booking.service";
import { paymentService, type PaymentConfig } from "@/services/payment.service";
import { chatService } from "@/services/chat.service";
import { reviewService } from "@/services/review.service";
import { useAuth } from "@/contexts/AuthContext";
import { useWishlist } from "@/contexts/WishlistContext";
import { useToast } from "@/components/ui/ToastBanner";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  AnimatedProgressBar,
  AnimatedSegmentedControl,
  ScalePressable,
  ShimmerBlock,
} from "@/components/motion/MotionPrimitives";
import {
  MakeOfferModal,
  TestDriveModal,
  WriteReviewModal,
} from "@/components/vehicle/VehicleActionModals";
import type { ExpertReview, Vehicle, VehicleReview, VehicleSpec } from "@/types";
import {
  formatINR,
  formatKilometers,
  formatShortDate,
  triggerHaptic,
} from "@/utils/formatters";
import { Shadows } from "@/constants/theme";
import { Market } from "@/constants/marketplace";
import { ListingGallery } from "@/components/ui/ListingGallery";
import { NativePressable } from "@/components/ui/NativePressable";

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "specs", label: "Specs" },
  { value: "features", label: "Features" },
  { value: "reviews", label: "Reviews" },
] as const;

type DetailTab = (typeof TABS)[number]["value"];

const formatLabel = (raw: string) =>
  raw
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());

export default function VechicleDetails() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { isAuthenticated, user } = useAuth();
  const { width: windowWidth } = useWindowDimensions();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { showToast } = useToast();

  const detailRequest = useRef(0);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [spec, setSpec] = useState<VehicleSpec | null>(null);
  const [similarOffers, setSimilarOffers] = useState<Vehicle[]>([]);
  const [locating, setLocating] = useState(false);
  const [reviews, setReviews] = useState<VehicleReview[]>([]);
  const [expertReview, setExpertReview] = useState<ExpertReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");

  // EMI state
  const [emiAmount, setEmiAmount] = useState(0);
  const [interestRate, setInterestRate] = useState(9.5);
  const [tenureYears, setTenureYears] = useState(5);

  // Modals
  const [bookingIntent, setBookingIntent] = useState<"book" | "place_order" | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [bookNowLoading, setBookNowLoading] = useState(false);
  const [testDriveOpen, setTestDriveOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [writeReviewOpen, setWriteReviewOpen] = useState(false);
  const [connectingChat, setConnectingChat] = useState(false);

  const loadVehicleData = useCallback(async () => {
    const request = ++detailRequest.current;
    setVehicle(null);
    setSpec(null);
    setReviews([]);
    setExpertReview(null);
    setLoading(true);
    setError(null);
    if (!id || typeof id !== "string") {
      setError("No vehicle selected");
      setLoading(false);
      return;
    }

    void vehicleService.getVehicleSpecification(id).then((result) => {
      if (request === detailRequest.current && result.success) setSpec(result.data?.specification || null);
    });
    void reviewService.getVehicleReviews(id).then((result) => {
      if (request === detailRequest.current && result.success && Array.isArray(result.data)) setReviews(result.data);
    });
    void reviewService.getExpertReview(id).then((result) => {
      if (request === detailRequest.current && result.success && result.data) setExpertReview(result.data);
    });

    const response = await vehicleService.getVehicleById(id);
    if (request !== detailRequest.current) return;
    if (response.success && response.data) {
      setVehicle(response.data);
      setEmiAmount(Math.round(response.data.price * 0.8));
    } else {
      setError(response.error || "Failed to load vehicle details.");
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void loadVehicleData();
    return () => { detailRequest.current += 1; };
  }, [loadVehicleData]);

  useEffect(() => {
    let active = true;
    void paymentService.getConfig().then((response) => {
      if (active && response.success && response.data) setPaymentConfig(response.data);
    });
    return () => { active = false; };
  }, []);

  const depositAvailable = paymentConfig?.bookingDeposits === "demo" ||
    (paymentConfig?.bookingDeposits === "live" && paymentConfig.enabled);
  const ownerView = !!user && vehicle?.ownerId === user.id;
  const unavailable = ownerView || vehicle?.saleStatus === "sold" || vehicle?.saleStatus === "withdrawn" ||
    (vehicle?.listingStatus != null && vehicle.listingStatus !== "live");
  useEffect(() => {
    if (!id || unavailable) return;
    let active = true;
    setSimilarOffers([]);
    void vehicleService.getVehicleOffers(id).then((response) => {
      if (active && response.success && Array.isArray(response.data)) {
        setSimilarOffers(response.data.filter((offer) => offer.id !== id).slice(0, 4));
      }
    });
    return () => { active = false; };
  }, [id, unavailable]);

  const rankNearbyOffers = async () => {
    if (!id || locating) return;
    const request = detailRequest.current;
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        showToast("Location was not shared", "You can still browse offers by price.", "info");
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (request !== detailRequest.current) return;
      const result = await vehicleService.getVehicleOffers(id, undefined, coords);
      if (request !== detailRequest.current) return;
      if (!result.success || !Array.isArray(result.data)) throw new Error(result.error || "Nearby offers could not be loaded.");
      setSimilarOffers(result.data.filter((offer) => offer.id !== id).slice(0, 4));
      if (!result.data.some((offer) => offer.id !== id && typeof offer.distanceKm === "number")) {
        showToast("No nearby distances available", "The sellers have not shared a precise location.", "info");
      }
    } catch (error) {
      if (request === detailRequest.current) showToast("Could not find nearby offers", error instanceof Error ? error.message : undefined, "warning");
    } finally {
      setLocating(false);
    }
  };

  const shareListing = async (listing: Vehicle) => {
    const url = `https://hand2mart.me/vehicles/${encodeURIComponent(listing.id)}`;
    try {
      if (Platform.OS !== "web") await Share.share({ message: `${listing.title} · ${url}` });
      else if (navigator.share) await navigator.share({ title: listing.title, url });
      else {
        await navigator.clipboard.writeText(url);
        showToast("Listing link copied", undefined, "success");
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) showToast("Could not share listing", undefined, "warning");
    }
  };

  const openDirections = async (destination: string) => {
    try {
      await Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`);
    } catch {
      showToast("Could not open directions", undefined, "warning");
    }
  };

  const galleryWidth = Math.min(windowWidth, 1080);

  const featureGroups = useMemo(() => {
    const raw = spec?.features || vehicle?.features;
    if (!raw) return [] as { category: string; items: string[] }[];

    if (Array.isArray(raw)) {
      const cleaned = raw.map((x) => String(x).trim()).filter(Boolean);
      return cleaned.length > 0 ? [{ category: "Highlights", items: cleaned }] : [];
    }

    if (typeof raw === "object") {
      const groups: { category: string; items: string[] }[] = [];
      const flatHighlights: string[] = [];

      Object.entries(raw).forEach(([k, val]) => {
        if (k === "source") return;
        if (Array.isArray(val) && val.length > 0) {
          groups.push({
            category: formatLabel(k),
            items: val.map((x) => String(x)),
          });
        } else if (val === true || val === "yes" || val === "true") {
          flatHighlights.push(formatLabel(k));
        }
      });

      if (flatHighlights.length > 0) {
        groups.unshift({ category: "Included Features", items: flatHighlights });
      }
      return groups;
    }
    return [];
  }, [spec?.features, vehicle?.features]);

  const monthlyEMI = useMemo(() => {
    const principal = Number(emiAmount) || 0;
    const monthlyRate = (Number(interestRate) || 0) / 1200;
    const months = Math.max(1, Math.round((Number(tenureYears) || 1) * 12));
    if (principal <= 0) return 0;
    if (monthlyRate === 0) return Math.round(principal / months);
    const emi =
      (principal * monthlyRate * Math.pow(1 + monthlyRate, months)) /
      (Math.pow(1 + monthlyRate, months) - 1);
    return Math.round(emi);
  }, [emiAmount, interestRate, tenureYears]);

  const requireLogin = (actionName: string): boolean => {
    if (isAuthenticated) return true;
    showToast("Sign in required", `Sign in from Profile to ${actionName}.`, "warning");
    return false;
  };

  const startConversation = async () => {
    if (!vehicle || unavailable || connectingChat) return;
    if (!isAuthenticated) {
      showToast("Sign in to message the seller", "Use your buyer or dealer account, then return to this listing.", "info");
      router.push("/(drawer)/(tabs)/Profile");
      return;
    }
    setConnectingChat(true);
    try {
      const response = await chatService.connectDealer(vehicle.id);
      if (response.success && response.data?.threadId) {
        router.navigate({ pathname: "/(drawer)/(tabs)/Messages", params: { threadId: response.data.threadId } });
      } else {
        showToast("Could not open conversation", response.error || "Please try again.", "error");
      }
    } finally {
      setConnectingChat(false);
    }
  };

  const handleToggleWishlist = async () => {
    if (!vehicle) return;
    triggerHaptic("medium");
    const res = await toggleWishlist(vehicle.id);
    if (!res.ok) {
      showToast("Wishlist", res.error || "Sign in required", "warning");
    } else {
      showToast(
        res.saved ? "Saved to Favorites" : "Removed from Favorites",
        vehicle.title,
        res.saved ? "success" : "info"
      );
    }
  };

  const handleConfirmBooking = async () => {
    if (!vehicle || !bookingIntent || unavailable || bookNowLoading) return;
    try {
      setBookNowLoading(true);
      const response = await bookingService.createBooking({
        vehicleId: vehicle.id,
        bookingType: bookingIntent,
        depositAmount: bookingIntent === "book" ? 1000 : undefined,
      });
      if (response.success) {
        setBookingIntent(null);
        showToast(bookingIntent === "book" ? "Vehicle reserved" : "Order request sent", undefined, "success");
        router.push("/(drawer)/(tabs)/Bookings");
      } else {
        showToast("Booking failed", response.error || "Unable to complete booking.", "error");
      }
    } catch (e: any) {
      showToast("Booking failed", e?.message || "Unable to complete booking.", "error");
    } finally {
      setBookNowLoading(false);
    }
  };

  const handleMarkHelpful = async (reviewId: string) => {
    const res = await reviewService.markAsHelpful(reviewId);
    if (res.success) {
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId ? { ...r, helpfulCount: r.helpfulCount + 1 } : r
        )
      );
      showToast("Marked helpful", undefined, "success");
    }
  };

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-[#F6F7F3] p-4">
        <ShimmerBlock height={300} borderRadius={24} />
        <ShimmerBlock height={120} borderRadius={24} style={{ marginTop: 16 }} />
        <ShimmerBlock height={240} borderRadius={24} style={{ marginTop: 16 }} />
      </SafeAreaView>
    );
  }

  if (error || !vehicle) {
    return (
      <SafeAreaView className="flex-1 bg-[#F6F7F3] justify-center px-6">
        <EmptyState
          icon="car-sport-outline"
          title="Vehicle unavailable"
          description={error || "We could not load this listing."}
          actionLabel={id ? "Retry" : undefined}
          onAction={id ? () => void loadVehicleData() : undefined}
        />
        <View className="mt-3 self-center">
          <Button title="Back to listings" variant="secondary" onPress={() => { if (router.canGoBack()) router.back(); else router.replace("/"); }} />
        </View>
      </SafeAreaView>
    );
  }

  const saved = isWishlisted(vehicle.id);
  const displayTitle =
    vehicle.title || `${vehicle.year} ${vehicle.brand} ${vehicle.model}`.trim();

  const locality = vehicle.city?.trim() || vehicle.location?.trim() || "India";
  const state = vehicle.state?.trim();
  const showState = state && !locality.split(",").some((part) => part.trim().toLowerCase() === state.toLowerCase());

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <ListingGallery key={vehicle.id} images={vehicle.images} width={galleryWidth}>
          <SafeAreaView
            edges={["top"]}
            style={{ position: "absolute", top: 0, left: 0, right: 0 }}
          >
            <View className="flex-row items-center justify-between px-4 pt-2">
              <ScalePressable
                accessibilityLabel="Back to listings"
                onPress={() => { if (router.canGoBack()) router.back(); else router.replace("/"); }}
                className="w-11 h-11 rounded-full bg-white items-center justify-center"
                style={Shadows.sm}
              >
                <Ionicons name="arrow-back" size={20} color="#0F172A" />
              </ScalePressable>

              <View className="flex-row items-center gap-2">
                <ScalePressable
                  accessibilityLabel={saved ? "Remove from saved vehicles" : "Save vehicle"}
                  accessibilityState={{ selected: saved }}
                  onPress={handleToggleWishlist}
                  className="w-11 h-11 rounded-full bg-white items-center justify-center"
                  style={Shadows.sm}
                >
                  <Ionicons
                    name={saved ? "heart" : "heart-outline"}
                    size={20}
                    color={saved ? "#EF4444" : "#0F172A"}
                  />
                </ScalePressable>
              </View>
            </View>
          </SafeAreaView>

        </ListingGallery>

        {/* Title & Price Header Card */}
        <View style={styles.section}>
          <View className="bg-white rounded-3xl p-5 border border-slate-100" style={Shadows.lg}>
            <View className="flex-row flex-wrap items-center gap-2 mb-2.5">
              <Badge
                label={vehicle.saleType === "auction" ? "Auction" : "Direct Sale"}
                tone={vehicle.saleType === "auction" ? "danger" : "info"}
                live={vehicle.saleType === "auction"}
              />
              {vehicle.registration?.rcStatus === "verified" ? (
                <Badge label="RC verified" tone="success" />
              ) : vehicle.registration?.rcStatus === "mismatch" ? (
                <Badge label="RC mismatch" tone="warning" />
              ) : vehicle.registration?.rcOnFile ? <Badge label="RC on file" tone="neutral" /> : null}
              {vehicle.negotiable ? <Badge label="Negotiable" tone="neutral" /> : null}
              {vehicle.saleStatus && vehicle.saleStatus !== "available" ? (
                <Badge label={vehicle.saleStatus} tone="warning" />
              ) : null}
            </View>

            <Text accessibilityRole="header" className="text-3xl font-extrabold text-slate-900 leading-tight tracking-tight">
              {displayTitle}
            </Text>
            <View className="flex-row items-center gap-1.5 mt-1.5">
              <Ionicons name="location-outline" size={14} color="#64748B" />
              <Text className="text-xs font-semibold text-slate-500">
                {locality}{showState ? `, ${state}` : ""}
              </Text>
            </View>

            <View className="flex-row items-baseline justify-between mt-4 pt-4 border-t border-slate-100">
              <View>
                <Text className="text-[10px] font-bold text-slate-400 tracking-widest uppercase">
                  ASKING PRICE
                </Text>
                <Text className="text-3xl font-black text-slate-900 mt-0.5">
                  {formatINR(vehicle.price)}
                </Text>
              </View>
              <View className="items-end">
                <Text className="text-[10px] font-bold text-slate-400 tracking-widest uppercase">
                  EST. EMI
                </Text>
                <Text className="text-sm font-extrabold text-blue-600 mt-0.5">
                  {formatINR(monthlyEMI)}/mo
                </Text>
              </View>
            </View>

            <View style={styles.quickActions}>
              {!unavailable && vehicle.testDriveAvailable === true && (vehicle.dealerId || vehicle.dealer?.id) ? (
                <NativePressable
                  accessibilityRole="button"
                  accessibilityLabel="Test Drive"
                  onPress={() => {
                    if (requireLogin("schedule a test drive")) setTestDriveOpen(true);
                  }}
                  style={({ pressed }) => [styles.quickAction, pressed && styles.pressed]}
                >
                  <Ionicons aria-hidden allowFontScaling={false} name="calendar-outline" size={16} color={Market.ink} />
                  <Text style={styles.quickActionLabel}>Test Drive</Text>
                </NativePressable>
              ) : null}

              <NativePressable
                accessibilityRole="button"
                accessibilityLabel="Make Offer"
                disabled={unavailable}
                onPress={() => {
                  if (requireLogin("send an offer")) setOfferOpen(true);
                }}
                style={({ pressed }) => [styles.quickAction, styles.offer, (pressed || unavailable) && styles.pressed]}
              >
                <Ionicons aria-hidden allowFontScaling={false} name="pricetag-outline" size={16} color={Market.green} />
                <Text style={[styles.quickActionLabel, styles.offerLabel]}>Make Offer</Text>
              </NativePressable>
            </View>
          </View>
        </View>

        {/* Segmented Tabs */}
        <View style={styles.section}>
          <AnimatedSegmentedControl
            value={activeTab}
            onChange={setActiveTab}
            options={TABS.map((t) => ({
              value: t.value,
              label: t.label,
              badge: t.value === "reviews" ? reviews.length : undefined,
            }))}
          />

          <View className="bg-white rounded-3xl p-5 mt-3 border border-slate-100" style={Shadows.sm}>
            {activeTab === "overview" ? (
              <View className="gap-4">
                <View>
                  <Text className="text-base font-extrabold text-slate-900">
                    About this vehicle
                  </Text>
                  <Text className="text-sm text-slate-600 mt-2 leading-6">
                    {vehicle.description ||
                      "The seller hasn’t added a description."}
                  </Text>
                </View>

                {/* Inspection Scores */}
                {(vehicle.exteriorScore || vehicle.interiorScore || vehicle.engineScore) ? (
                  <View className="bg-slate-50 rounded-2xl p-4 gap-3 border border-slate-100">
                    <Text className="text-xs font-extrabold text-slate-900 tracking-wider uppercase">
                      Inspection Report
                    </Text>
                    {vehicle.exteriorScore ? (
                      <View>
                        <View className="flex-row justify-between mb-1">
                          <Text className="text-xs font-semibold text-slate-600">Exterior</Text>
                          <Text className="text-xs font-bold text-slate-900">{vehicle.exteriorScore}/10</Text>
                        </View>
                        <AnimatedProgressBar percentage={vehicle.exteriorScore * 10} fillColor="#2563EB" />
                      </View>
                    ) : null}
                    {vehicle.interiorScore ? (
                      <View>
                        <View className="flex-row justify-between mb-1">
                          <Text className="text-xs font-semibold text-slate-600">Interior</Text>
                          <Text className="text-xs font-bold text-slate-900">{vehicle.interiorScore}/10</Text>
                        </View>
                        <AnimatedProgressBar percentage={vehicle.interiorScore * 10} fillColor="#059669" />
                      </View>
                    ) : null}
                    {vehicle.engineScore ? (
                      <View>
                        <View className="flex-row justify-between mb-1">
                          <Text className="text-xs font-semibold text-slate-600">Engine & Mechanical</Text>
                          <Text className="text-xs font-bold text-slate-900">{vehicle.engineScore}/10</Text>
                        </View>
                        <AnimatedProgressBar percentage={vehicle.engineScore * 10} fillColor="#0F172A" />
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {/* Registration & Ownership */}
                {vehicle.registration ? (
                  <View className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                    <Text className="text-xs font-extrabold text-slate-900 tracking-wider uppercase mb-3">
                      Registration & History
                    </Text>
                    <View className="gap-2">
                      <View className="flex-row justify-between">
                        <Text className="text-xs text-slate-500">Registration</Text>
                        <Text className="text-xs font-bold text-slate-900">
                          {vehicle.registration.registrationNumberMasked ||
                            vehicle.registration.registrationState ||
                            "—"}
                        </Text>
                      </View>
                      <View className="flex-row justify-between">
                        <Text className="text-xs text-slate-500">Owners</Text>
                        <Text className="text-xs font-bold text-slate-900">
                          {vehicle.registration.numberOfOwners ?? vehicle.numberOfOwners ?? "Not provided"}
                        </Text>
                      </View>
                      <View className="flex-row justify-between">
                        <Text className="text-xs text-slate-500">Insurance</Text>
                        <Text className="text-xs font-bold text-slate-900 capitalize">
                          {vehicle.registration.insuranceType ||
                            (vehicle.registration.insuranceActive ? "Active" : "Check with seller")}
                        </Text>
                      </View>
                      <View className="flex-row justify-between">
                        <Text className="text-xs text-slate-500">Accident / Flood</Text>
                        <Text className="text-xs font-bold text-market-ink">
                          {vehicle.registration.accidentHistory === true || vehicle.registration.floodDamage === true
                            ? "Reported"
                            : vehicle.registration.accidentHistory === false && vehicle.registration.floodDamage === false
                              ? "None reported"
                              : "Not provided"}
                        </Text>
                      </View>
                    </View>
                  </View>
                ) : null}

                {/* Dealer Card */}
                {vehicle.dealer || vehicle.dealershipName ? (
                  <View className="bg-market-forest rounded-2xl p-4 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-3 flex-1">
                      <View className="w-11 h-11 rounded-xl bg-market-green items-center justify-center">
                        <Ionicons name="storefront" size={20} color="#FFFFFF" />
                      </View>
                      <View className="flex-1">
                        <Text className="text-white font-extrabold text-sm" numberOfLines={1}>
                          {vehicle.dealer?.dealershipName || vehicle.dealershipName}
                        </Text>
                        <Text className="text-slate-300 text-xs mt-0.5" numberOfLines={1}>
                          {vehicle.dealer?.address || vehicle.city}
                        </Text>
                      </View>
                    </View>
                    {(vehicle.dealer?.rating || vehicle.dealerRating) ? (
                      <View className="bg-white/15 px-2.5 py-1 rounded-full flex-row items-center gap-1">
                        <Ionicons name="star" size={12} color="#FBBF24" />
                        <Text className="text-white text-xs font-bold">
                          {Number(vehicle.dealer?.rating || vehicle.dealerRating).toFixed(1)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}

            {activeTab === "specs" ? (
              <View className="gap-3">
                <View className="flex-row flex-wrap justify-between gap-y-3">
                  {[
                    { label: "Year", value: String(vehicle.year || "—") },
                    { label: "Odometer", value: formatKilometers(vehicle.kilometersDriven) },
                    { label: "Fuel", value: String(vehicle.fuelType || "—").toUpperCase() },
                    { label: "Transmission", value: String(vehicle.transmission || "—").toUpperCase() },
                    { label: "Body Type", value: vehicle.bodyType || spec?.bodyType || "—" },
                    { label: "Color", value: vehicle.color || "—" },
                    {
                      label: "Engine",
                      value:
                        vehicle.engineCc || spec?.engine?.displacement
                          ? `${vehicle.engineCc || spec?.engine?.displacement} cc`
                          : "—",
                    },
                    {
                      label: "Mileage",
                      value: vehicle.mileageKmpl ? `${vehicle.mileageKmpl} km/l` : "—",
                    },
                  ].map((item) => (
                    <View
                      key={item.label}
                      className="w-[48.5%] bg-slate-50 border border-slate-100 rounded-2xl p-3.5"
                    >
                      <Text className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                        {item.label}
                      </Text>
                      <Text className="text-sm font-extrabold text-slate-900 mt-1" numberOfLines={1}>
                        {item.value}
                      </Text>
                    </View>
                  ))}
                </View>

                {spec?.engine?.maxPower || spec?.engine?.maxTorque ? (
                  <View className="bg-blue-50 border border-blue-100 rounded-2xl p-4 mt-1">
                    <Text className="text-[11px] font-extrabold text-blue-700 tracking-wider uppercase mb-2">
                      Factory Spec Sheet
                    </Text>
                    {spec.engine.maxPower ? (
                      <Text className="text-xs text-slate-700 font-semibold">
                        Power: {spec.engine.maxPower}
                      </Text>
                    ) : null}
                    {spec.engine.maxTorque ? (
                      <Text className="text-xs text-slate-700 font-semibold mt-1">
                        Torque: {spec.engine.maxTorque}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}

            {activeTab === "features" ? (
              <View className="gap-4">
                {featureGroups.length === 0 ? (
                  <Text className="text-sm text-slate-500">
                    Detailed feature highlights are not listed for this vehicle yet.
                  </Text>
                ) : (
                  featureGroups.map((group) => (
                    <View key={group.category}>
                      <Text className="text-xs font-extrabold text-slate-400 tracking-wider uppercase mb-2.5">
                        {group.category}
                      </Text>
                      <View className="flex-row flex-wrap gap-2">
                        {group.items.map((item) => (
                          <View
                            key={item}
                            className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 flex-row items-center gap-1.5"
                          >
                            <Ionicons name="checkmark-circle" size={14} color="#059669" />
                            <Text className="text-xs font-semibold text-slate-800">{item}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ))
                )}
              </View>
            ) : null}

            {activeTab === "reviews" ? (
              <View className="gap-4">
                {expertReview ? (
                  <View className="bg-slate-900 rounded-2xl p-4">
                    <View className="flex-row items-center justify-between mb-2">
                      <Badge label="Expert Review" tone="warning" />
                      <Text className="text-amber-400 font-black text-base">
                        {expertReview.overallRating}/10
                      </Text>
                    </View>
                    <Text className="text-white font-extrabold text-base">
                      {expertReview.title}
                    </Text>
                    <Text className="text-slate-300 text-xs mt-1.5 leading-5">
                      {expertReview.summary}
                    </Text>
                    {expertReview.verdict ? (
                      <Text className="text-emerald-300 text-xs font-semibold mt-2">
                        Verdict: {expertReview.verdict}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                <View className="flex-row items-center justify-between">
                  <Text className="text-sm font-extrabold text-slate-900">
                    Owner Reviews ({reviews.length})
                  </Text>
                  <ScalePressable
                    onPress={() => {
                      if (requireLogin("write a review")) setWriteReviewOpen(true);
                    }}
                    className="bg-blue-50 px-3 py-1.5 rounded-full"
                  >
                    <Text className="text-xs font-bold text-blue-700">+ Write Review</Text>
                  </ScalePressable>
                </View>

                {reviews.length === 0 ? (
                  <Text className="text-sm text-slate-500">
                    No owner reviews yet. Be the first to review this model!
                  </Text>
                ) : (
                  reviews.map((rev) => (
                    <View
                      key={rev.id}
                      className="bg-slate-50 border border-slate-100 rounded-2xl p-4"
                    >
                      <View className="flex-row items-center justify-between mb-1.5">
                        <Text className="text-xs font-extrabold text-slate-900">
                          {rev.user
                            ? `${rev.user.firstName} ${rev.user.lastName}`.trim() || "Reviewer"
                            : "Owner"}
                        </Text>
                        <View className="flex-row items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Ionicons
                              key={s}
                              name={s <= rev.overallRating ? "star" : "star-outline"}
                              size={12}
                              color={s <= rev.overallRating ? "#F59E0B" : "#CBD5E1"}
                            />
                          ))}
                        </View>
                      </View>
                      {rev.title ? (
                        <Text className="text-sm font-bold text-slate-900 mb-1">
                          {rev.title}
                        </Text>
                      ) : null}
                      <Text className="text-xs text-slate-600 leading-5">
                        {rev.reviewText}
                      </Text>
                      <View className="flex-row items-center justify-between mt-3">
                        <Text className="text-[11px] text-slate-400">
                          {formatShortDate(rev.createdAt)}
                        </Text>
                        <Pressable
                          onPress={() => void handleMarkHelpful(rev.id)}
                          className="flex-row items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-slate-200"
                        >
                          <Ionicons name="thumbs-up-outline" size={12} color="#475569" />
                          <Text className="text-[11px] font-bold text-slate-600">
                            Helpful ({rev.helpfulCount})
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ))
                )}
              </View>
            ) : null}
          </View>
        </View>

        {/* EMI Calculator */}
        <View style={styles.section}>
          <View className="bg-white rounded-3xl p-5 border border-slate-100" style={Shadows.sm}>
            <Text className="text-lg font-black text-slate-900">EMI Estimator</Text>
            <Text className="text-xs text-slate-500 mt-0.5">
              Adjust loan amount, interest rate, and tenure.
            </Text>

            <View className="mt-4 gap-3.5">
              <View style={styles.emiRow} className="bg-slate-50 rounded-2xl p-3">
                <Text className="text-xs font-bold text-slate-500">Loan Amount</Text>
                <View style={styles.emiStepper}>
                  <ScalePressable
                    accessibilityLabel="Decrease loan amount"
                    onPress={() => setEmiAmount((v) => Math.max(0, v - 50000))}
                    className="w-11 h-11 rounded-full bg-white border border-slate-200 items-center justify-center"
                  >
                    <Text className="font-bold text-slate-900">-</Text>
                  </ScalePressable>
                  <Text className="text-sm font-extrabold text-slate-900 min-w-[90px] text-center">
                    {formatINR(emiAmount)}
                  </Text>
                  <ScalePressable
                    accessibilityLabel="Increase loan amount"
                    onPress={() => setEmiAmount((v) => v + 50000)}
                    className="w-11 h-11 rounded-full bg-white border border-slate-200 items-center justify-center"
                  >
                    <Text className="font-bold text-slate-900">+</Text>
                  </ScalePressable>
                </View>
              </View>

              <View style={styles.emiRow} className="bg-slate-50 rounded-2xl p-3">
                <Text className="text-xs font-bold text-slate-500">Interest Rate</Text>
                <View style={styles.emiStepper}>
                  <ScalePressable
                    accessibilityLabel="Decrease interest rate"
                    onPress={() =>
                      setInterestRate((v) => Math.max(5, Number((v - 0.5).toFixed(1))))
                    }
                    className="w-11 h-11 rounded-full bg-white border border-slate-200 items-center justify-center"
                  >
                    <Text className="font-bold text-slate-900">-</Text>
                  </ScalePressable>
                  <Text className="text-sm font-extrabold text-slate-900 min-w-[60px] text-center">
                    {interestRate.toFixed(1)}%
                  </Text>
                  <ScalePressable
                    accessibilityLabel="Increase interest rate"
                    onPress={() =>
                      setInterestRate((v) => Math.min(20, Number((v + 0.5).toFixed(1))))
                    }
                    className="w-11 h-11 rounded-full bg-white border border-slate-200 items-center justify-center"
                  >
                    <Text className="font-bold text-slate-900">+</Text>
                  </ScalePressable>
                </View>
              </View>

              <View style={styles.emiRow} className="bg-slate-50 rounded-2xl p-3">
                <Text className="text-xs font-bold text-slate-500">Tenure</Text>
                <View style={styles.emiStepper}>
                  <ScalePressable
                    accessibilityLabel="Decrease tenure"
                    onPress={() => setTenureYears((v) => Math.max(1, v - 1))}
                    className="w-11 h-11 rounded-full bg-white border border-slate-200 items-center justify-center"
                  >
                    <Text className="font-bold text-slate-900">-</Text>
                  </ScalePressable>
                  <Text className="text-sm font-extrabold text-slate-900 min-w-[60px] text-center">
                    {tenureYears} yrs
                  </Text>
                  <ScalePressable
                    accessibilityLabel="Increase tenure"
                    onPress={() => setTenureYears((v) => Math.min(8, v + 1))}
                    className="w-11 h-11 rounded-full bg-white border border-slate-200 items-center justify-center"
                  >
                    <Text className="font-bold text-slate-900">+</Text>
                  </ScalePressable>
                </View>
              </View>
            </View>

            <View className="mt-4 pt-4 border-t border-slate-100 flex-row items-center justify-between">
              <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Estimated Monthly EMI
              </Text>
              <Text className="text-2xl font-black text-blue-600">{formatINR(monthlyEMI)}</Text>
            </View>
          </View>
        </View>
        <View className="mx-4 mt-4 flex-row flex-wrap gap-2">
          {(!vehicle.listingStatus || vehicle.listingStatus === "live") ? <Button title="Share listing" variant="secondary" onPress={() => void shareListing(vehicle)} /> : null}
          <Button title="Ask the assistant about this vehicle" variant="secondary" onPress={() => router.push({ pathname: "/(drawer)/(tabs)/Assistant", params: { listingId: vehicle.id } })} />
        </View>
        {vehicle.dealerId || vehicle.dealer?.id ? <View className="mx-4 mt-3 items-start"><Button title="View dealership" variant="secondary" onPress={() => router.push({ pathname: "/Dealers", params: { dealerId: vehicle.dealerId || vehicle.dealer?.id } })} /></View> : null}
        {similarOffers.length > 0 ? (
          <View className="mx-4 mt-4 bg-white rounded-3xl p-4 border border-slate-200">
            <Text accessibilityRole="header" className="text-lg font-black text-slate-950 mb-2">Compare seller offers</Text>
            <View className="items-start pb-2"><Button title="Find nearest offers" variant="secondary" size="sm" loading={locating} onPress={() => void rankNearbyOffers()} /></View>
            {similarOffers.map((offer) => (
              <View key={offer.id} className="flex-row items-center justify-between gap-3 border-t border-slate-100 py-3">
                <Pressable accessibilityRole="button" onPress={() => router.push({
                  pathname: "/components/VechicleDetails", params: { id: offer.id },
                })} className="flex-1">
                  <Text className="text-sm font-bold text-slate-950">{offer.title}</Text>
                  <Text className="text-xs text-slate-600">{offer.dealer?.dealershipName || offer.city}{typeof offer.distanceKm === "number" ? ` · ${offer.distanceKm.toFixed(1)} km` : ""}</Text>
                </Pressable>
                <View className="items-end gap-1">
                  <Text className="font-bold text-blue-700">{formatINR(offer.price)}</Text>
                  {offer.dealer?.address || offer.dealer?.location ? <Button title="Directions" variant="ghost" size="sm" onPress={() => {
                    const location = offer.dealer?.location;
                    const place = typeof location === "object" && location && typeof location.latitude === "number" && typeof location.longitude === "number"
                      ? `${location.latitude},${location.longitude}`
                      : [offer.dealer?.dealershipName, offer.dealer?.address, offer.city].filter(Boolean).join(", ");
                    void openDirections(place);
                  }} /> : null}
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      {/* Sticky Bottom Bar */}
      <SafeAreaView edges={["bottom", "left", "right"]} style={styles.actionsSafeArea}>
        <View style={styles.bottomActions}>
          <View className="flex-1 min-w-[125px]">
            <Button
              title="Message seller"
              disabled={unavailable}
              loading={connectingChat}
              variant="secondary"
              leftIcon="chatbubble-ellipses-outline"
              onPress={() => void startConversation()}
            />
          </View>
          {depositAvailable && vehicle.saleStatus !== "reserved" ? (
            <View className="flex-1 min-w-[125px]">
              <Button
                title="Reserve ₹1,000"
                variant="secondary"
                disabled={unavailable}
                onPress={() => {
                  if (requireLogin("reserve this vehicle")) setBookingIntent("book");
                }}
              />
            </View>
          ) : null}
          <View className="flex-1 min-w-[125px]">
            <Button
              title="Place order"
              variant="dark"
              disabled={unavailable}
              leftIcon="checkmark-circle-outline"
              onPress={() => {
                if (requireLogin("place an order")) setBookingIntent("place_order");
              }}
            />
          </View>
        </View>
      </SafeAreaView>

      <ConfirmDialog
        visible={bookingIntent !== null}
        title={bookingIntent === "book" ? "Reserve this vehicle?" : "Request to buy?"}
        description={bookingIntent === "book"
          ? `Hold ${displayTitle} with ₹1,000 from your Hand2Mart wallet. Check your booking for the refund deadline.`
          : `Send the seller a purchase request for ${displayTitle}. No deposit is charged.`}
        confirmLabel={bookingIntent === "book" ? "Reserve" : "Send request"}
        loading={bookNowLoading}
        onConfirm={() => void handleConfirmBooking()}
        onCancel={() => setBookingIntent(null)}
      />

      <TestDriveModal
        visible={testDriveOpen}
        vehicle={vehicle}
        onClose={() => setTestDriveOpen(false)}
      />

      <MakeOfferModal
        visible={offerOpen}
        vehicle={vehicle}
        onClose={() => setOfferOpen(false)}
      />

      <WriteReviewModal
        visible={writeReviewOpen}
        vehicleId={vehicle.id}
        onClose={() => setWriteReviewOpen(false)}
        onSubmitted={() => void loadVehicleData()}
      />

    </View>
  );
}

const styles = StyleSheet.create({
  emiRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  emiStepper: { flexDirection: "row", alignItems: "center", gap: 6 },
  screen: { flex: 1, backgroundColor: Market.canvas },
  scrollContent: { width: "100%", maxWidth: 1080, alignSelf: "center", paddingBottom: 24 },
  section: { paddingHorizontal: 16, marginTop: 14 },
  quickActions: { flexDirection: "row", gap: 8, marginTop: 14 },
  quickAction: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 8, paddingVertical: 10, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: Market.canvas, borderWidth: 1, borderColor: Market.line },
  quickActionLabel: { flexShrink: 1, fontSize: 13, fontWeight: "700", color: Market.ink },
  offer: { backgroundColor: Market.light },
  offerLabel: { color: Market.green },
  pressed: { opacity: 0.65 },
  actionsSafeArea: { backgroundColor: Market.surface, borderTopWidth: 1, borderTopColor: Market.line },
  bottomActions: { width: "100%", maxWidth: 1080, alignSelf: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
});
