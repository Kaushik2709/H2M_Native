import React, { useCallback, useEffect, useRef, useState } from "react";
import { canSell, WAITLIST_NAV_LABEL } from "@/lib/closed-launch";
import { chatEntry } from "@/utils/chat-entry";
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { useWishlist } from "@/contexts/WishlistContext";
import { vehicleService } from "@/services/vehicle.service";
import { auctionService } from "@/services/auction.service";
import { bookingService } from "@/services/booking.service";
import { dealerVerificationStatus, kycService, type DealerVerificationProfile } from "@/services/kyc.service";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListingPhoto } from "@/components/ui/ListingPhoto";
import { useToast } from "@/components/ui/ToastBanner";
import {
  FadeInSlide,
  ScalePressable,
  ShimmerBlock,
} from "@/components/motion/MotionPrimitives";
import { ListingEditor } from "@/components/profile/ListingEditor";
import { CreateAuctionModal } from "@/components/profile/CreateAuctionModal";
import { DealerReferrals } from "@/components/profile/DealerReferrals";
import { RecordSaleDialog } from "@/components/profile/RecordSaleDialog";
import { authService } from "@/services/auth.service";
import { useChatRealtime } from "@/contexts/ChatRealtimeContext";
import { businessGateCodes } from "@/utils/listing";
import { DealerVerification, TradeVerificationDialog } from "@/components/profile/DealerVerification";
import { EditProfileModal, KycModal } from "@/components/profile/ProfileModals";
import type { UserKycStatus, Vehicle } from "@/types";
import { formatCompactINR } from "@/utils/formatters";
import { Shadows } from "@/constants/theme";
import { Market } from "@/constants/marketplace";

const listingBadgeTone = (status?: string) => {
  if (status === "live") return "success" as const;
  if (status === "pending_approval") return "warning" as const;
  if (status === "rejected") return "danger" as const;
  return "neutral" as const;
};

export default function ProfileScreen({ dealerWorkspace = false }: { dealerWorkspace?: boolean }) {
  const router = useRouter();
  const { foreground, subscribe } = useChatRealtime();
  const { verifyTrade, fix } = useLocalSearchParams<{ verifyTrade?: string; fix?: string }>();
  const { width, fontScale } = useWindowDimensions();
  const { user, isAuthenticated, isLoading, signOut, refreshUser } = useAuth();
  const { items: wishlistItems } = useWishlist();
  const { showToast } = useToast();

  const [myVehicles, setMyVehicles] = useState<Vehicle[]>([]);
  const [bidsCount, setBidsCount] = useState(0);
  const [bookingsCount, setBookingsCount] = useState(0);
  const [dealer, setDealer] = useState<DealerVerificationProfile | null>(null);
  const [auctionVehicle, setAuctionVehicle] = useState<Vehicle | null>(null);
  const [listingEditor, setListingEditor] = useState<{ vehicle: Vehicle } | null>(null);
  const [kycStatus, setKycStatus] = useState<UserKycStatus | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [kycOpen, setKycOpen] = useState(false);
  const [busyVehicleId, setBusyVehicleId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Vehicle | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState<Vehicle | null>(null);
  const [tradeOpen, setTradeOpen] = useState(verifyTrade === "1");
  const [fixId, setFixId] = useState(fix);
  const [inventoryError, setInventoryError] = useState("");
  const tradeStatus = dealerVerificationStatus(dealer);
  const sellingEnabled = canSell(user);
  const loadGeneration = useRef(0);

  useEffect(() => { if (fix) setFixId(fix); }, [fix]);
  useEffect(() => { if (verifyTrade === "1") setTradeOpen(true); }, [verifyTrade]);

  const loadProfileData = useCallback(async () => {
    if (!isAuthenticated) return;
    const generation = ++loadGeneration.current;
    const identity = authService.getIdentityVersion();
    try {
      setLoadingData(true);
      const [vehRes, bidsRes, bookRes, kycRes, dealerRes] = await Promise.all([
        sellingEnabled ? vehicleService.getMyVehicles(true) : { success: true, data: [], error: undefined },
        auctionService.getMyBids(1, 50),
        bookingService.getMyBookings(),
        kycService.getUserKycStatus(),
        user?.userType === "dealer" || dealerWorkspace ? kycService.getDealerMe() : null,
      ]);

      if (generation !== loadGeneration.current || identity !== authService.getIdentityVersion()) return;
      if (dealerRes?.success && dealerRes.data?.id) setDealer(dealerRes.data);
      if (vehRes.success && Array.isArray(vehRes.data)) {
        setMyVehicles(vehRes.data.filter((v) => v.saleStatus !== "withdrawn" || v.listingStatus === "draft"));
        setInventoryError("");
      } else setInventoryError(vehRes.error || "Could not load your listings.");
      if (bidsRes.success && Array.isArray(bidsRes.data)) {
        setBidsCount(bidsRes.data.length);
      }
      if (bookRes.success && Array.isArray(bookRes.data)) {
        setBookingsCount(bookRes.data.length);
      }
      if (kycRes.success && kycRes.data) {
        setKycStatus(kycRes.data);
      }
    } finally {
      if (generation === loadGeneration.current) {
        setLoadingData(false);
        setRefreshing(false);
      }
    }
  }, [isAuthenticated, user?.userType, dealerWorkspace, sellingEnabled]);

  useFocusEffect(useCallback(() => {
    if (isAuthenticated) {
      void loadProfileData();
    } else {
      setMyVehicles([]);
      setDealer(null);
      setBidsCount(0);
      setBookingsCount(0);
      setKycStatus(null);
    }
  }, [isAuthenticated, loadProfileData]));

  useFocusEffect(useCallback(() => {
    if (!isAuthenticated || !foreground || (user?.userType !== "dealer" && !dealerWorkspace)) return;
    void loadProfileData();
    return subscribe((event) => {
      if (event.type === "dealer_verification") void loadProfileData();
    });
  }, [dealerWorkspace, foreground, isAuthenticated, loadProfileData, subscribe, user?.userType]));

  const handleSubmitListing = async (vehicle: Vehicle) => {
    if (tradeStatus === "pending") return;
    if (tradeStatus === "rejected" || tradeStatus === "not_submitted") {
      setTradeOpen(true);
      return;
    }
    try {
      setBusyVehicleId(vehicle.id);
      const res = await vehicleService.submitVehicle(vehicle.id);
      if (res.success) {
        showToast("Submitted", "Listing sent for approval.", "success");
        await loadProfileData();
      } else {
        showToast("Cannot submit", res.error || "Check listing requirements.", "warning");
        if (businessGateCodes.has(res.code || "")) {
          if (res.code !== "trade_verification_pending") setTradeOpen(true);
          await loadProfileData();
        } else if (res.code !== "listing_not_editable") setFixId(vehicle.id);
        else await loadProfileData();
      }
    } finally {
      setBusyVehicleId(null);
    }
  };

  const handleWithdrawListing = async (vehicle: Vehicle) => {
    try {
      setBusyVehicleId(vehicle.id);
      const res = await vehicleService.withdrawVehicle(vehicle.id);
      if (res.success) {
        setConfirmWithdraw(null);
        showToast("Withdrawn", "Listing moved back to draft.", "info");
        await loadProfileData();
      } else {
        showToast("Failed", res.error || "Could not withdraw.", "error");
      }
    } finally {
      setBusyVehicleId(null);
    }
  };

  const handleDeleteListing = async () => {
    if (!confirmDelete) return;
    try {
      setBusyVehicleId(confirmDelete.id);
      const res = await vehicleService.deleteVehicle(confirmDelete.id);
      if (res.success) {
        setMyVehicles((prev) => prev.filter((v) => v.id !== confirmDelete.id));
        showToast("Listing deleted", undefined, "info");
      } else {
        showToast("Delete failed", res.error || "Unable to delete.", "error");
      }
    } finally {
      setBusyVehicleId(null);
      setConfirmDelete(null);
    }
  };

  if (isLoading) {
    return (
      <View className="flex-1 bg-market-canvas p-4 pt-8">
        <ShimmerBlock height={170} borderRadius={28} />
        <ShimmerBlock height={90} borderRadius={20} style={{ marginTop: 16 }} />
      </View>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <AuthPromptCard
        eyebrow="PROFILE"
        title="Welcome to Hand2Mart"
        subtitle="Sign in to manage listings, verify KYC, track bids, and view saved vehicles."
      />
    );
  }

  const displayName = `${user.firstName || ""} ${user.lastName || ""}`.trim();

  const memberSince = user.createdAt ? new Date(user.createdAt).getFullYear() : null;
  const verified = Boolean(user.isKycVerified || kycStatus?.isKycVerified);
  const kycPending = !verified && kycStatus?.status === "pending";
  const kycRejected = !verified && kycStatus?.status === "rejected";
  const compact = width < 360 || fontScale > 1.2;
  const stackedActions = width < 340 || fontScale > 1.2;

  return (
    <View className="flex-1 bg-market-canvas">
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40, width: "100%", maxWidth: 980, alignSelf: "center" }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadProfileData();
            }}
          />
        }
      >
        <LinearGradient
          colors={[Market.hero, Market.green]}
          style={styles.accountCard}
        >
          <View style={styles.accountIdentity}>
            <View style={styles.avatar}>
              {user.avatarUrl ? (
                <Image source={{ uri: user.avatarUrl }} style={styles.avatarImage} resizeMode="cover" />
              ) : (
                <Text style={styles.avatarInitial}>{(displayName || user.email || "U").charAt(0).toUpperCase()}</Text>
              )}
            </View>
            <Text accessibilityRole="header" style={styles.accountName}>{displayName || "Your profile"}</Text>
          </View>

          <View style={styles.accountDetails}>
            {user.email ? <Text selectable textBreakStrategy="simple" style={styles.accountEmail}>{user.email}</Text> : null}
            {memberSince ? <Text style={styles.accountEmail}>Since {memberSince}</Text> : null}
            <View style={styles.accountBadges}>
              <Badge label={user.userType} tone={user.userType === "dealer" ? "warning" : "info"} />
              <Badge
                label={verified ? "KYC verified" : kycPending ? "KYC under review" : kycRejected ? "KYC needs attention" : "KYC needed"}
                tone={verified ? "success" : kycPending || kycRejected ? "warning" : "neutral"}
              />
            </View>
          </View>

          <View style={[styles.accountActions, stackedActions && styles.stackedActions]}>
            <View style={stackedActions ? undefined : styles.accountAction}>
              <Button title="Edit Profile" variant="secondary" size="sm" leftIcon="create-outline" onPress={() => setEditOpen(true)} />
            </View>
            <View style={stackedActions ? undefined : styles.accountAction}>
              <Button title={verified || kycPending ? "View KYC" : kycRejected ? "Update KYC" : "Verify KYC"} variant="secondary" size="sm"
                leftIcon="shield-checkmark-outline" onPress={() => setKycOpen(true)} />
            </View>
          </View>
        </LinearGradient>

        <View style={styles.stats}>
          {[
            ...(sellingEnabled ? [{ label: "LISTINGS", value: myVehicles.length }] : []),
            { label: "MY BIDS", value: bidsCount },
            { label: "WISHLIST", value: wishlistItems.length },
            { label: "BOOKINGS", value: bookingsCount },
          ].map((stat) => (
            <View key={stat.label} style={[styles.stat, sellingEnabled && compact && styles.compactStat]}>
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>

        {user.userType === "dealer" ? <View className="flex-row flex-wrap gap-2 mb-3">
          <Button title="Dealership insights" variant="secondary" onPress={() => router.push({ pathname: "/Tools", params: { section: "insights" } })} />
          <Button title="Inspection bookings" variant="secondary" onPress={() => router.push({ pathname: "/Tools", params: { section: "inspections" } })} />
        </View> : null}
        {user.userType === "admin" ? <Button title="Admin workspace" variant="secondary"
          onPress={() => router.push("/admin")} /> : null}
        <View style={styles.reviewAction}>
          <Button title="Review a purchase" variant="secondary" size="sm" rightIcon="chevron-forward" onPress={() => router.push("/OwnerReviews")} />
        </View>
        {user.userType === "dealer" || dealerWorkspace ? <DealerVerification dealer={dealer} onOpen={() => setTradeOpen(true)} /> : null}
        {user.userType === "dealer" ? <View className="flex-row flex-wrap gap-2 mb-3">
          {dealerWorkspace ? <Button title="Inbox" variant="secondary" size="sm" onPress={() => router.push({ pathname: "/chat", params: { mode: "inbox" } })} /> : null}
          {!dealerWorkspace ? <Button title="Dealer workspace" variant="secondary" size="sm" onPress={() => router.push("/dealer")} /> : null}
          <Button title="Dealer KYC" variant="secondary" size="sm" onPress={() => router.push("/dealer/kyc")} />
        </View> : null}
        {dealer && user.userType === "dealer" ? <DealerReferrals key={dealer.id} /> : null}

        {!sellingEnabled ? (
          <View style={styles.reviewAction}>
            <Button title={WAITLIST_NAV_LABEL} variant="outline" onPress={() => router.push("/Sell")} />
          </View>
        ) : (
        <FadeInSlide index={2} style={styles.listingsSection}>
          {inventoryError ? <View className="mb-3 gap-2"><Text accessibilityRole="alert" className="text-red-800">{inventoryError}</Text>
            <Button title="Retry listings" variant="secondary" size="sm" onPress={() => void loadProfileData()} /></View> : null}
          <View className="flex-row items-center justify-between gap-2 mb-3">
            <View className="flex-1 min-w-0">
              <Text accessibilityRole="header" className="text-lg font-extrabold text-market-ink">My Listings</Text>
              <Text className="text-xs text-market-muted">
                Manage drafts, approvals, and live listings
              </Text>
            </View>
            {myVehicles.length > 0 ? (
              <Button title={dealerWorkspace ? "List a vehicle" : "New listing"} variant="secondary" size="sm" leftIcon="add"
                onPress={() => dealerWorkspace ? router.push(chatEntry("I want to sell my car")) : router.push("/Sell")} />
            ) : null}
          </View>

          {loadingData && myVehicles.length === 0 ? (
            <ShimmerBlock height={140} borderRadius={24} />
          ) : myVehicles.length === 0 ? (
            <EmptyState
              icon="car-sport-outline"
              title="No listings yet"
              description="Create a listing for a car or bike you want to sell."
              actionLabel="Create a listing"
              onAction={() => router.push("/(drawer)/(tabs)/Sell")}
            />
          ) : (
            myVehicles.map((v) => {
              const title = v.title || `${v.year} ${v.brand} ${v.model}`.trim();
              const photo = v.images?.find((image) => image.trim());
              const status = v.listingStatus || (v.isActive ? "live" : "draft");
              const busy = busyVehicleId === v.id;

              return (
                <View
                  key={v.id}
                  className="bg-white rounded-3xl p-3.5 mb-3 border border-slate-100"
                  style={Shadows.sm}
                >
                  <ScalePressable
                    onPress={() =>
                      router.push({
                        pathname: "/components/VechicleDetails",
                        params: { id: v.id },
                      })
                    }
                    className="flex-row gap-3.5"
                  >
                    <ListingPhoto uri={photo} label={title} style={styles.listingPhoto} />
                    <View className="flex-1 justify-between">
                      <View className="flex-row items-start justify-between gap-2">
                        <Text className="text-sm font-extrabold text-slate-900 flex-1" numberOfLines={2}>
                          {title}
                        </Text>
                        <Badge label={status.replace(/_/g, " ")} tone={listingBadgeTone(status)} />
                      </View>
                      <Text className="text-base font-black text-emerald-700 mt-1">
                        {formatCompactINR(v.price)}
                      </Text>
                      <Text className="text-[11px] text-slate-400">
                        {v.viewsCount || 0} views • {v.city}
                      </Text>
                    </View>
                  </ScalePressable>

                  {v.rejectionReason ? (
                    <Text className="text-xs text-red-600 mt-2 bg-red-50 rounded-xl px-3 py-2">
                      Rejected: {v.rejectionReason}
                    </Text>
                  ) : null}

                  {v.saleStatus !== "sold" ? (
                  <View className="flex-row flex-wrap gap-2 mt-3 pt-3 border-t border-slate-100">
                    <Button title={status === "draft" || status === "rejected" ? "Fix and submit" : "Edit"} size="sm" variant="secondary" disabled={busy} onPress={() => setFixId(v.id)} />
                    {status === "live" ? (
                      <Button title="Record sale" size="sm" variant="secondary" disabled={busy} onPress={() => setListingEditor({ vehicle: v })} />
                    ) : null}
                    {status === "live" && v.saleStatus === "available" && v.saleType !== "auction" &&
                      (user.userType === "admin" || (user.userType === "dealer" && dealer?.verification?.status === "verified")) ? (
                      <Button title="Create auction" variant="secondary" size="sm" disabled={busy} onPress={() => setAuctionVehicle(v)} />
                    ) : null}
                    {(status === "draft" || status === "rejected") ? (
                      <View style={styles.listingAction}>
                        <Button
                          title={tradeStatus === "pending" ? "Waiting for business verification" : tradeStatus === "rejected" ? "Fix business details" : tradeStatus === "not_submitted" ? "Verify business to submit" : "Submit for verification"}
                          disabled={tradeStatus === "pending"}
                          variant="primary"
                          size="sm"
                          loading={busy}
                          onPress={() => void handleSubmitListing(v)}
                        />
                      </View>
                    ) : (
                      <View style={styles.listingAction}>
                        <Button
                          title="Withdraw"
                          variant="secondary"
                          size="sm"
                          loading={busy}
                          onPress={() => setConfirmWithdraw(v)}
                        />
                      </View>
                    )}
                    <View style={styles.listingAction}>
                      <Button
                        title="Delete"
                        variant="danger"
                        size="sm"
                        disabled={busy}
                        onPress={() => setConfirmDelete(v)}
                      />
                    </View>
                  </View>
                  ) : null}
                </View>
              );
            })
          )}
        </FadeInSlide>
        )}

        {/* Account Shortcuts */}
        <FadeInSlide index={3} className="bg-white rounded-3xl overflow-hidden border border-slate-100" style={Shadows.sm}>
          {[
            {
              icon: "heart-outline" as const,
              title: "Saved Wishlist",
              subtitle: `${wishlistItems.length} saved vehicles`,
              onPress: () => router.push("/(drawer)/(tabs)/Favorites"),
            },
            {
              icon: "calendar-outline" as const,
              title: "Bookings & Test Drives",
              subtitle: "Reservations, scheduled drives & offers",
              onPress: () => router.push("/(drawer)/(tabs)/Bookings"),
            },
            {
              icon: "notifications-outline" as const,
              title: "Notifications",
              subtitle: "Alerts and activity history",
              onPress: () => router.push("/(drawer)/(tabs)/Notifications"),
            },
            {
              icon: "log-out-outline" as const,
              title: "Sign Out",
              subtitle: "End your current session",
              danger: true,
              onPress: () => {
                void signOut();
              },
            },
          ].map((item, idx, arr) => (
            <ScalePressable
              key={item.title}
              onPress={item.onPress}
              className={`flex-row items-center px-4 py-4 ${
                idx < arr.length - 1 ? "border-b border-slate-100" : ""
              }`}
            >
              <View
                className={`w-10 h-10 rounded-2xl items-center justify-center mr-3 ${
                  item.danger ? "bg-red-50" : "bg-slate-100"
                }`}
              >
                <Ionicons
                  name={item.icon}
                  size={19}
                  color={item.danger ? "#DC2626" : "#0F1729"}
                />
              </View>
              <View className="flex-1">
                <Text
                  className={`text-sm font-bold ${
                    item.danger ? "text-red-600" : "text-slate-900"
                  }`}
                >
                  {item.title}
                </Text>
                <Text className="text-xs text-slate-400">{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#CBD5E1" />
            </ScalePressable>
          ))}
        </FadeInSlide>
      </ScrollView>

      <EditProfileModal
        visible={editOpen}
        user={user}
        onClose={() => setEditOpen(false)}
        onUpdated={refreshUser}
      />

      <KycModal
        visible={kycOpen}
        kycStatus={kycStatus}
        onClose={() => setKycOpen(false)}
        onSubmitted={loadProfileData}
      />

      {auctionVehicle ? <CreateAuctionModal key={auctionVehicle.id} vehicle={auctionVehicle} onClose={() => setAuctionVehicle(null)} onCreated={(id) => {
        setAuctionVehicle(null);
        router.push({ pathname: "/auction/[id]", params: { id } });
      }} /> : null}

      {listingEditor ? <RecordSaleDialog vehicle={listingEditor.vehicle} onClose={() => setListingEditor(null)} onSaved={loadProfileData} /> : null}
      {fixId ? <ListingEditor key={fixId} id={fixId} verification={tradeStatus} onVerify={() => setTradeOpen(true)}
        onClose={() => { setFixId(undefined); if (fix) router.setParams({ fix: undefined }); }} onSaved={loadProfileData} /> : null}
      {tradeOpen ? <TradeVerificationDialog dealer={dealer} onClose={() => setTradeOpen(false)} onSubmitted={loadProfileData} /> : null}
      <ConfirmDialog visible={Boolean(confirmWithdraw)} title="Withdraw listing?" destructive confirmLabel="Withdraw"
        description="This listing will return to private draft. Buyers will no longer see it or be able to book it. Existing buyer commitments may close."
        loading={Boolean(busyVehicleId)} onCancel={() => setConfirmWithdraw(null)}
        onConfirm={() => { if (confirmWithdraw) void handleWithdrawListing(confirmWithdraw); }} />

      <ConfirmDialog
        visible={Boolean(confirmDelete)}
        destructive
        title="Delete Listing?"
        description={`Remove ${confirmDelete?.title || "this vehicle"} from your listings? This cannot be undone.`}
        confirmLabel="Delete"
        loading={Boolean(busyVehicleId)}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => void handleDeleteListing()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  accountCard: { borderRadius: 22, padding: 16, marginBottom: 14, gap: 12 },
  accountIdentity: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 48, height: 48, flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: 24, overflow: "hidden", backgroundColor: "#FFFFFF26" },
  avatarImage: { width: "100%", height: "100%" },
  avatarInitial: { fontSize: 22, fontWeight: "800", color: Market.surface },
  accountName: { flex: 1, minWidth: 0, color: Market.surface, fontSize: 20, fontWeight: "800" },
  accountDetails: { gap: 6 },
  accountEmail: { color: "#ECF2FD", fontSize: 13 },
  accountBadges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  accountActions: { flexDirection: "row", gap: 8 },
  stackedActions: { flexDirection: "column" },
  accountAction: { flex: 1, minWidth: 0 },
  reviewAction: { marginBottom: 16 },
  listingAction: { flexGrow: 1, flexBasis: 116 },
  listingsSection: { marginBottom: 20 },
  listingPhoto: { width: 96, height: 96, borderRadius: 16 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 },
  stat: { flexGrow: 1, flexBasis: 0, alignItems: "center", justifyContent: "center", gap: 2, paddingHorizontal: 4, paddingVertical: 10, backgroundColor: Market.surface, borderWidth: 1, borderColor: Market.line, borderRadius: 12 },
  compactStat: { flexBasis: "46%" },
  statValue: { color: Market.ink, fontSize: 20, fontWeight: "800" },
  statLabel: { color: Market.muted, fontSize: 10, textAlign: "center", fontWeight: "700" },
});
