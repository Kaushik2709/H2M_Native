import {useRcTransfer} from "@/components/vehicle/RcTransfer";
import {purchaseRequestService} from "@/services/purchase-request.service";
import {buyerActionsFor} from "@/lib/buyer-actions";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { chatEntry } from "@/utils/chat-entry";
import {
  useWindowDimensions,
  Linking,
  Platform,
  Share,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { vehicleService } from "@/services/vehicle.service";
import { bookingService } from "@/services/booking.service";
import { paymentService, type PaymentConfig } from "@/services/payment.service";
import { inspectionService } from "@/services/inspection.service";
import { reviewService } from "@/services/review.service";
import { useAuth } from "@/contexts/AuthContext";
import { useWishlist } from "@/contexts/WishlistContext";
import { useToast } from "@/components/ui/ToastBanner";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Badge } from "@/components/ui/Badge";
import { VehicleColors, VehicleImages, VehicleRegistrationDetails, VehicleVariants, VehicleVideos } from "@/components/vehicle/VehicleAdditionalDetails";
import { VehicleDealerDistance } from "@/components/vehicle/VehicleDealerDistance";
import { VehicleFacts, VehicleOverviewSpecs, VehicleSpecifications } from "@/components/vehicle/VehicleSpecifications";
import { InspectionBooking } from "@/components/vehicle/InspectionBooking";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  AnimatedProgressBar,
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
  formatShortDate,
  triggerHaptic,
} from "@/utils/formatters";
import { Shadows } from "@/constants/theme";
import { Market } from "@/constants/marketplace";
import { ListingGallery } from "@/components/ui/ListingGallery";
import { NativePressable } from "@/components/ui/NativePressable";

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "specs", label: "Specs & Features" },
  { value: "variants", label: "Variants" },
  { value: "images", label: "Images" },
  { value: "colors", label: "Colors" },
  { value: "videos", label: "Videos" },
  { value: "reviews", label: "Reviews" },
] as const;

type DetailTab = (typeof TABS)[number]["value"];

export default function VechicleDetails() {
  const { id, inspect } = useLocalSearchParams<{ id?: string; inspect?: string }>();
  const listingId = typeof id === "string" ? id : undefined;
  const {user}=useAuth();
  return <VehicleDetailScreen key={`${listingId}:${user?.id}:${inspect}`} id={listingId} inspect={inspect === "1"} />;
}

function VehicleDetailScreen({ id, inspect }: { id?: string; inspect: boolean }) {
  const router = useRouter();
  const { isAuthenticated, user } = useAuth();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { showToast } = useToast();

  const detailRequest = useRef(0);
  const listingScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const inspectionFocused = useRef(false);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [spec, setSpec] = useState<VehicleSpec | null>(null);
  const [similarOffers, setSimilarOffers] = useState<Vehicle[]>([]);
  const [locating, setLocating] = useState(false);
  const [reviews, setReviews] = useState<VehicleReview[]>([]);
  const [expertReview, setExpertReview] = useState<ExpertReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");

  // EMI state
  const [emiAmount, setEmiAmount] = useState(0);
  const [interestRate, setInterestRate] = useState(8.9);
  const [tenureYears, setTenureYears] = useState(5);

  // Modals
  const [bookingIntent, setBookingIntent] = useState<"book" | "place_order" | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [inspectionAvailable, setInspectionAvailable] = useState(false);
  const [bookNowLoading, setBookNowLoading] = useState(false);
  const [testDriveOpen, setTestDriveOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [writeReviewOpen, setWriteReviewOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    const request = ++detailRequest.current;
    void vehicleService.getVehicleSpecification(id).then((result) => {
      if (request === detailRequest.current && result.success) setSpec(result.data?.specification || null);
    });
    void reviewService.getVehicleReviews(id).then((result) => {
      if (request === detailRequest.current && result.success && Array.isArray(result.data)) setReviews(result.data);
    });
    void vehicleService.getVehicleById(id).then((response) => {
      if (request !== detailRequest.current) return;
      if (response.success && response.data) {
        setVehicle(response.data);
        setEmiAmount(Math.round(response.data.price * 0.8));
        if (response.data.expertReviewId !== null || response.data.expertRating != null) {
          void reviewService.getExpertReview(id).then((result) => {
            if (request === detailRequest.current && result.success && result.data) setExpertReview(result.data);
          });
        }
      } else {
        setError(response.error || "Failed to load vehicle details.");
      }
      setLoading(false);
    });
    return () => { detailRequest.current += 1; };
  }, [id, refresh]);

  const reloadVehicleData = () => {
    setVehicle(null);
    setSpec(null);
    setSimilarOffers([]);
    setInspectionAvailable(false);
    setReviews([]);
    setExpertReview(null);
    setLoading(true);
    setError(null);
    setRefresh((previous) => previous + 1);
  };

  useEffect(() => {
    let active = true;
    void paymentService.getConfig().then((response) => {
      if (active && response.success && response.data) setPaymentConfig(response.data);
    });
    return () => { active = false; };
  }, []);

  const depositAvailable = paymentConfig?.bookingDeposits === "demo" ||
    (paymentConfig?.bookingDeposits === "live" && paymentConfig.enabled);
  const rc=useRcTransfer();
  const buyer=buyerActionsFor(user,vehicle);
  const ownerView = !!user && vehicle?.ownerId === user.id;
  const unavailable = ownerView || vehicle?.saleStatus === "sold" || vehicle?.saleStatus === "withdrawn" ||
    (vehicle?.listingStatus != null && vehicle.listingStatus !== "live");
  const dealerId = vehicle?.dealer?.id || vehicle?.dealerId;
  const availableListingId = unavailable ? undefined : vehicle?.id;
  const inspectionVehicleId = buyer.inspection && dealerId ? availableListingId : undefined;

  useEffect(() => {
    if (!inspectionVehicleId||isAuthenticated) return;
    let active = true;
    void inspectionService.options(inspectionVehicleId).then((result) => {
      if (active && result.success) setInspectionAvailable(Boolean(result.data?.providers?.length));
    });
    return () => { active = false; };
  }, [inspectionVehicleId,isAuthenticated]);

  useEffect(() => {
    if (!availableListingId) return;
    let active = true;
    void vehicleService.getVehicleOffers(availableListingId).then((response) => {
      if (active && response.success && Array.isArray(response.data)) {
        setSimilarOffers(response.data.filter((offer) => offer.id !== availableListingId).slice(0, 4));
      }
    });
    return () => { active = false; };
  }, [availableListingId]);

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
    const url = `https://app.hand2mart.com/vehicles/${encodeURIComponent(listing.id)}`;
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
    showToast("Sign in required", `Sign in to ${actionName}.`, "warning");
    router.push({pathname:"/auth",params:{next:`/vehicles/${encodeURIComponent(id||"")}${inspect?"?inspect=1":""}`}});
    return false;
  };

  const openListingChat = (dealer: boolean) => {
    if (!vehicle || unavailable) return;
    const text = dealer ? "I want to talk to the dealer about this " : "Tell me about this ";
    router.push(chatEntry(text + vehicle.title, vehicle.id));
  };

  const handleToggleWishlist = async () => {
    if (!vehicle || !requireLogin("save this vehicle")) return;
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
        if (rc.checked) {
          const latest = await purchaseRequestService.getForVehicle(vehicle.id);
          const requestId = latest.data?.id;
          const transfer = requestId
            ? await rc.run(() => purchaseRequestService.requestRcTransfer(requestId))
            : undefined;
          showToast(
            bookingIntent === "book" ? "Vehicle reserved" : "Order request sent",
            transfer?.success
              ? "Hand2Mart will handle the RC transfer."
              : "RC transfer was not added. You can request it from Offers.",
            transfer?.success ? "success" : "warning",
          );
          router.push({ pathname: "/Bookings", params: { tab: "offers", incoming: "0" } });
          return;
        }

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

  if (id && loading) {
    return (
      <SafeAreaView className="flex-1 bg-market-canvas p-4">
        <ShimmerBlock height={300} borderRadius={24} />
        <ShimmerBlock height={120} borderRadius={24} style={{ marginTop: 16 }} />
        <ShimmerBlock height={240} borderRadius={24} style={{ marginTop: 16 }} />
      </SafeAreaView>
    );
  }

  if (error || !vehicle) {
    return (
      <SafeAreaView className="flex-1 bg-market-canvas justify-center px-6">
        <EmptyState
          icon="car-sport-outline"
          title="Vehicle unavailable"
          description={id ? error || "We could not load this listing." : "No vehicle selected."}
          actionLabel={id ? "Retry" : undefined}
          onAction={id ? reloadVehicleData : undefined}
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

  const locality = vehicle.location?.trim() || vehicle.city?.trim() || "India";
  const state = vehicle.state?.trim();
  const viewDealer = () => { if (dealerId) router.push({ pathname: "/Dealers", params: { dealerId } }); };
  const shareable = !vehicle.listingStatus || vehicle.listingStatus === "live";
  const showState = state && !locality.split(",").some((part) => part.trim().toLowerCase() === state.toLowerCase());

  return (
    <SafeAreaView edges={["top"]} style={styles.screen}>
      <ScrollView ref={listingScroll} style={styles.screen} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <ListingGallery key={vehicle.id} images={vehicle.images} width={galleryWidth}>
          <View
            style={{ position: "absolute", top: 0, left: 0, right: 0 }}
          >
            <View className="flex-row items-center justify-between px-4 pt-2">
              <ScalePressable
                accessibilityLabel="Back to listings"
                onPress={() => { if (router.canGoBack()) router.back(); else router.replace("/"); }}
                className="w-11 h-11 rounded-full bg-white items-center justify-center"
                style={Shadows.sm}
              >
                <Ionicons name="arrow-back" size={20} color="#0F1729" />
              </ScalePressable>

              <View className="flex-row items-center gap-2">
                {shareable ? (
                  <ScalePressable accessibilityRole="button" accessibilityLabel="Share this vehicle"
                    onPress={() => void shareListing(vehicle)}
                    className="w-11 h-11 rounded-full bg-white items-center justify-center" style={Shadows.sm}>
                    <Ionicons name="share-social-outline" size={20} color="#0F1729" />
                  </ScalePressable>
                ) : null}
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
                    color={saved ? "#EF4444" : "#0F1729"}
                  />
                </ScalePressable>
              </View>
            </View>
          </View>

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
            {ownerView && (vehicle.listingStatus === "draft" || vehicle.listingStatus === "rejected" || vehicle.listingStatus === "pending_approval") ? (
              <View className="my-3 gap-2 rounded-xl bg-amber-50 p-3">
                <Text className="font-bold text-amber-950">
                  {vehicle.listingStatus === "pending_approval" ? "Awaiting approval" : vehicle.listingStatus === "rejected" ? "Correction requested" : "Private draft"}
                </Text>
                <Text className="text-amber-950">{vehicle.rejectionReason || "This listing will appear in the catalog after approval."}</Text>
                {user?.userType === "dealer" && vehicle.listingStatus !== "pending_approval" ? (
                  <Button title="Fix and submit" size="sm" variant="secondary" onPress={() => router.push({ pathname: "/dealer", params: { fix: vehicle.id } })} />
                ) : null}
              </View>
            ) : null}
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
                <Text className="text-sm font-extrabold text-market-primary mt-0.5">
                  {formatINR(monthlyEMI)}/mo
                </Text>
              </View>
            </View>

            {typeof vehicle.viewsCount === "number" && vehicle.viewsCount > 0 ? (
              <Text className="text-xs text-slate-500 mt-3">
                {vehicle.viewsCount.toLocaleString("en-IN")} {vehicle.viewsCount === 1 ? "listing view" : "listing views"}
              </Text>
            ) : null}

            <View className="mt-4"><VehicleFacts vehicle={vehicle} /></View>

            <View style={styles.quickActions}>
              {!unavailable && buyer.testDrive && vehicle.testDriveAvailable === true && (vehicle.dealerId || vehicle.dealer?.id) ? (
                <NativePressable
                  accessibilityRole="button"
                  accessibilityLabel="Schedule test drive"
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
                disabled={unavailable||!buyer.purchase}
                onPress={() => {
                  if (requireLogin("send an offer")) setOfferOpen(true);
                }}
                style={({ pressed }) => [styles.quickAction, styles.offer, (pressed || unavailable) && styles.pressed]}
              >
                <Ionicons aria-hidden allowFontScaling={false} name="pricetag-outline" size={16} color={Market.green} />
                <Text style={[styles.quickActionLabel, styles.offerLabel]}>Make Offer</Text>
              </NativePressable>
            </View>
            {buyer.note&&<Text className="mt-3 text-market-muted">{buyer.note}</Text>}
            {!unavailable&&buyer.purchase&&<View className="mt-4 gap-3">
            {depositAvailable&&vehicle.saleStatus!=="reserved"&&<Button title="Book ₹1,000" variant="soft" onPress={()=>{if(requireLogin("reserve this vehicle"))setBookingIntent("book")}}/>}
            <Button title="Request full purchase" variant="outline" onPress={()=>{if(requireLogin("request this purchase"))setBookingIntent("place_order")}}/>
            {isAuthenticated?rc.optIn:<Button title="Let Hand2Mart handle the RC transfer" variant="ghost" onPress={()=>requireLogin("request RC transfer")}/>}
            </View>}
          </View>
        </View>

        <VehicleRegistrationDetails vehicle={vehicle} signIn={()=>requireLogin("view vehicle history")} />

        {/* Vehicle information */}
        <View style={styles.section}>
          <View accessibilityRole="tablist" className="flex-row flex-wrap gap-1.5">
            {TABS.map(({ value, label }) => {
              const selected = activeTab === value;
              return (
                <NativePressable key={value} accessibilityRole="tab" accessibilityState={{ selected }} aria-selected={selected}
                  onPress={() => setActiveTab(value)}
                  className={`min-h-[44px] justify-center rounded-xl px-3 ${selected ? "bg-market-ink" : "bg-market-light"}`}>
                  <Text className={`text-sm font-semibold ${selected ? "text-white" : "text-market-ink"}`}>
                    {label}{value === "reviews" && reviews.length > 0 ? ` (${reviews.length})` : ""}
                  </Text>
                </NativePressable>
              );
            })}
          </View>

          <View className="bg-white rounded-3xl p-5 mt-3 border border-slate-100" style={Shadows.sm}>
            {activeTab === "overview" ? (
              <View className="gap-4">
                <VehicleOverviewSpecs vehicle={vehicle} spec={spec} />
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
                        <AnimatedProgressBar percentage={vehicle.exteriorScore * 10} fillColor={Market.primary} />
                      </View>
                    ) : null}
                    {vehicle.interiorScore ? (
                      <View>
                        <View className="flex-row justify-between mb-1">
                          <Text className="text-xs font-semibold text-slate-600">Interior</Text>
                          <Text className="text-xs font-bold text-slate-900">{vehicle.interiorScore}/10</Text>
                        </View>
                        <AnimatedProgressBar percentage={vehicle.interiorScore * 10} fillColor={Market.wa} />
                      </View>
                    ) : null}
                    {vehicle.engineScore ? (
                      <View>
                        <View className="flex-row justify-between mb-1">
                          <Text className="text-xs font-semibold text-slate-600">Engine & Mechanical</Text>
                          <Text className="text-xs font-bold text-slate-900">{vehicle.engineScore}/10</Text>
                        </View>
                        <AnimatedProgressBar percentage={vehicle.engineScore * 10} fillColor={Market.ink} />
                      </View>
                    ) : null}
                  </View>
                ) : null}

              </View>
            ) : null}

            {activeTab === "specs" ? <VehicleSpecifications vehicle={vehicle} spec={spec} /> : null}
            {activeTab === "variants" ? <VehicleVariants vehicle={vehicle} spec={spec} /> : null}
            {activeTab === "images" ? <VehicleImages vehicle={vehicle} /> : null}
            {activeTab === "colors" ? <VehicleColors vehicle={vehicle} spec={spec} /> : null}
            {activeTab === "videos" ? <VehicleVideos vehicle={vehicle} /> : null}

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
                    className="bg-market-light px-3 py-1.5 rounded-full"
                  >
                    <Text className="text-xs font-bold text-market-primary-strong">+ Write Review</Text>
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

        {vehicle.dealer && dealerId ? (
          <VehicleDealerDistance key={`${vehicle.id}:${dealerId}`} dealer={vehicle.dealer} onViewDealer={viewDealer} />
        ) : dealerId ? (
          <View className="mx-4 mt-3 items-start"><Button title="View dealership" variant="secondary" onPress={viewDealer} /></View>
        ) : null}
        {inspectionVehicleId && (isAuthenticated || inspectionAvailable) ? (
          <View onLayout={({ nativeEvent }) => {
            if (!inspect || inspectionFocused.current) return;
            inspectionFocused.current = true;
            listingScroll.current?.scrollTo({ y: nativeEvent.layout.y, animated: false });
          }}>
          {isAuthenticated ? (
          <InspectionBooking key={`${user?.id}:${inspectionVehicleId}`} vehicleId={inspectionVehicleId} car={displayTitle} autoOpen={inspect} />
          ) : (
          <View className="mx-4 mt-4"><Button title="Sign in to book an inspection" variant="secondary"
            onPress={() => requireLogin("book an inspection")} /></View>
          )}
          </View>
        ) : null}
        {/* EMI Calculator */}
        <View style={styles.section}>
          <View className="bg-white rounded-3xl p-5 border border-slate-100" style={Shadows.sm}>
            <Text accessibilityRole="header" className="text-lg font-black text-slate-900">EMI Calculator</Text>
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
                  <TextInput accessibilityLabel="Loan amount in rupees" keyboardType="number-pad"
                    value={emiAmount > 0 ? String(emiAmount) : ""} placeholder="0"
                    onChangeText={(value) => setEmiAmount(Number(value.replace(/[^0-9]/g, "").slice(0, 9)))}
                    className="text-sm font-extrabold text-slate-900 min-w-[90px] text-center bg-white rounded-md px-1 py-2" />
                  <ScalePressable
                    accessibilityLabel="Increase loan amount"
                    onPress={() => setEmiAmount((v) => Math.min(999999999, v + 50000))}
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
                    onPress={() => setTenureYears((v) => Math.min(7, v + 1))}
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
              <Text className="text-2xl font-black text-market-primary">{formatINR(monthlyEMI)}</Text>
            </View>
          </View>
        </View>
        <View className="mx-4 mt-4 flex-row flex-wrap gap-2">
          <Button title="Rate this vehicle" variant="secondary" onPress={() => {
            if (requireLogin("rate this vehicle")) setWriteReviewOpen(true);
          }} />
        </View>
        {paymentConfig && !depositAvailable && !unavailable ? (
          <Text className="mx-4 mt-3 text-sm text-slate-600">Reservation deposits are currently unavailable. You can still send a purchase request or chat with the dealer.</Text>
        ) : null}
        {!unavailable && similarOffers.length > 0 ? (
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
                  <Text className="font-bold text-market-primary-strong">{formatINR(offer.price)}</Text>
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
          {windowWidth >= 440 * Math.max(1, fontScale) && <View className="flex-1 justify-center"><Text numberOfLines={1} className="text-market-muted text-xs">{displayTitle}</Text><Text numberOfLines={1} adjustsFontSizeToFit className="font-bold text-market-ink">{formatINR(vehicle.price)}</Text></View>}
          <Button title="Dealer" size="sm" disabled={unavailable} variant="outline" leftIcon="storefront-outline" onPress={()=>openListingChat(true)}/>
          <Button title={vehicle.vehicleType==="bike"?"Ask about this bike":"Ask about this car"} size="sm" leftIcon="sparkles" variant="glow" disabled={unavailable} onPress={()=>openListingChat(false)}/>
        </View>
      </SafeAreaView>

      <ConfirmDialog
        visible={bookingIntent !== null && !rc.terms}
        title={bookingIntent === "book" ? "Reserve this vehicle?" : "Request to buy?"}
        description={bookingIntent === "book"
          ? `Hold ${displayTitle} with ₹1,000 from your Hand2Mart wallet. Check your booking for the refund deadline.`
          : `Send the seller a purchase request for ${displayTitle}. No deposit is charged.`}
        confirmLabel={bookingIntent === "book" ? "Reserve" : "Send request"}
        loading={bookNowLoading}
        onConfirm={() => void handleConfirmBooking()}
        onCancel={() => setBookingIntent(null)}
      >{rc.optIn}</ConfirmDialog>
      {rc.terms}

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
        onSubmitted={reloadVehicleData}
      />

    </SafeAreaView>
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
  bottomActions: { width: "100%", maxWidth: 1080, alignSelf: "center", flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
});
