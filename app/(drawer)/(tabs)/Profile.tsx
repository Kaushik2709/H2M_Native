import React, { useCallback, useState } from "react";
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
import { kycService, type DealerVerificationProfile } from "@/services/kyc.service";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastBanner";
import {
  FadeInSlide,
  ScalePressable,
  ShimmerBlock,
} from "@/components/motion/MotionPrimitives";
import { ListingEditor } from "@/components/profile/ListingEditor";
import { CreateAuctionModal } from "@/components/profile/CreateAuctionModal";
import { DealerReferrals } from "@/components/profile/DealerReferrals";
import { DealerVerification } from "@/components/profile/DealerVerification";
import { EditProfileModal, KycModal } from "@/components/profile/ProfileModals";
import type { UserKycStatus, Vehicle } from "@/types";
import { FALLBACK_VEHICLE_IMAGE, formatCompactINR } from "@/utils/formatters";
import { Shadows } from "@/constants/theme";
import { Market } from "@/constants/marketplace";

const listingBadgeTone = (status?: string) => {
  if (status === "live") return "success" as const;
  if (status === "pending_approval") return "warning" as const;
  if (status === "rejected") return "danger" as const;
  return "neutral" as const;
};

export default function ProfileScreen() {
  const router = useRouter();
  const { verifyTrade } = useLocalSearchParams<{ verifyTrade?: string }>();
  const { width, fontScale } = useWindowDimensions();
  const { user, isAuthenticated, isLoading, signOut, refreshUser } = useAuth();
  const { items: wishlistItems } = useWishlist();
  const { showToast } = useToast();

  const [myVehicles, setMyVehicles] = useState<Vehicle[]>([]);
  const [bidsCount, setBidsCount] = useState(0);
  const [bookingsCount, setBookingsCount] = useState(0);
  const [dealer, setDealer] = useState<DealerVerificationProfile | null>(null);
  const [auctionVehicle, setAuctionVehicle] = useState<Vehicle | null>(null);
  const [listingEditor, setListingEditor] = useState<{ vehicle: Vehicle; recordSale: boolean } | null>(null);
  const [kycStatus, setKycStatus] = useState<UserKycStatus | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [kycOpen, setKycOpen] = useState(false);
  const [busyVehicleId, setBusyVehicleId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Vehicle | null>(null);

  const loadProfileData = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setLoadingData(true);
      const [vehRes, bidsRes, bookRes, kycRes, dealerRes] = await Promise.all([
        vehicleService.getMyVehicles(true),
        auctionService.getMyBids(1, 50),
        bookingService.getMyBookings(),
        kycService.getUserKycStatus(),
        user?.userType === "dealer" ? kycService.getDealerMe() : null,
      ]);

      setDealer(dealerRes?.success && dealerRes.data?.id ? dealerRes.data : null);
      if (vehRes.success && Array.isArray(vehRes.data)) {
        setMyVehicles(vehRes.data.filter((v) => v.saleStatus !== "withdrawn"));
      }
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
      setLoadingData(false);
      setRefreshing(false);
    }
  }, [isAuthenticated, user?.userType]);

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

  const handleSubmitListing = async (vehicle: Vehicle) => {
    try {
      setBusyVehicleId(vehicle.id);
      const res = await vehicleService.submitVehicle(vehicle.id);
      if (res.success) {
        showToast("Submitted", "Listing sent for approval.", "success");
        await loadProfileData();
      } else {
        showToast("Cannot submit", res.error || "Check listing requirements.", "warning");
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
      <View className="flex-1 bg-[#F6F7F3] p-4 pt-8">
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
  const compact = width < 360 || fontScale > 1.2;
  const stackedActions = width < 320 || fontScale > 1.2;

  return (
    <View className="flex-1 bg-[#F6F7F3]">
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
              <Badge label={verified ? "KYC Verified" : "KYC Needed"} tone={verified ? "success" : "neutral"} />
            </View>
          </View>

          <View style={[styles.accountActions, stackedActions && styles.stackedActions]}>
            <View style={stackedActions ? undefined : styles.accountAction}>
              <Button title="Edit Profile" variant="secondary" size="sm" leftIcon="create-outline" onPress={() => setEditOpen(true)} />
            </View>
            <View style={stackedActions ? undefined : styles.accountAction}>
              <Button title={verified ? "KYC Verified" : "Verify KYC"} variant="primary" size="sm"
                leftIcon="shield-checkmark-outline" onPress={() => setKycOpen(true)} />
            </View>
          </View>
        </LinearGradient>

        <View style={styles.stats}>
          {[
            { label: "LISTINGS", value: myVehicles.length },
            { label: "MY BIDS", value: bidsCount },
            { label: "WISHLIST", value: wishlistItems.length },
            { label: "BOOKINGS", value: bookingsCount },
          ].map((stat) => (
            <View key={stat.label} style={[styles.stat, compact && styles.compactStat]}>
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>

        <Button title="Review a purchase" variant="secondary" onPress={() => router.push("/OwnerReviews")} />
        {dealer ? <DealerVerification key={`${dealer.id}:${verifyTrade || ""}`} initialOpen={verifyTrade === "1"} dealer={dealer} onUpdated={loadProfileData} /> : null}
        {dealer && user.userType === "dealer" ? <DealerReferrals key={dealer.id} /> : null}

        {/* My Listings */}
        <FadeInSlide index={2} className="mb-5">
          <View className="flex-row items-center justify-between gap-2 mb-3">
            <View className="flex-1 min-w-0">
              <Text className="text-lg font-black text-slate-900">My Listings</Text>
              <Text className="text-xs text-slate-500">
                Manage drafts, approvals, and live listings
              </Text>
            </View>
            <ScalePressable
              onPress={() => router.push("/(drawer)/(tabs)/Sell")}
              accessibilityLabel="New listing"
              className="bg-slate-900 min-h-[44px] justify-center px-3.5 py-2 rounded-full"
            >
              <Text className="text-white text-xs font-bold">+ New</Text>
            </ScalePressable>
          </View>

          {loadingData && myVehicles.length === 0 ? (
            <ShimmerBlock height={140} borderRadius={24} />
          ) : myVehicles.length === 0 ? (
            <EmptyState
              icon="car-sport-outline"
              title="No listings yet"
              description="List your car or bike with AI spec detection in under 2 minutes."
              actionLabel="Sell Vehicle"
              onAction={() => router.push("/(drawer)/(tabs)/Sell")}
            />
          ) : (
            myVehicles.map((v) => {
              const title = v.title || `${v.year} ${v.brand} ${v.model}`.trim();
              const img = v.images?.[0] || FALLBACK_VEHICLE_IMAGE;
              const status = v.listingStatus || "draft";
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
                    <Image
                      source={{ uri: img }}
                      className="w-24 h-24 rounded-2xl bg-slate-100"
                      resizeMode="cover"
                    />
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
                    <Button title="Edit listing" size="sm" variant="secondary" disabled={busy} onPress={() => setListingEditor({ vehicle: v, recordSale: false })} />
                    {status === "live" ? (
                      <Button title="Record sale" size="sm" variant="secondary" disabled={busy} onPress={() => setListingEditor({ vehicle: v, recordSale: true })} />
                    ) : null}
                    {status === "live" && v.saleStatus === "available" && v.saleType !== "auction" &&
                      (user.userType === "admin" || (user.userType === "dealer" && dealer?.verification?.status === "verified")) ? (
                      <Button title="Create auction" variant="secondary" size="sm" disabled={busy} onPress={() => setAuctionVehicle(v)} />
                    ) : null}
                    {(status === "draft" || status === "rejected") ? (
                      <View className="flex-1">
                        <Button
                          title="Submit"
                          variant="primary"
                          size="sm"
                          loading={busy}
                          onPress={() => void handleSubmitListing(v)}
                        />
                      </View>
                    ) : (
                      <View className="flex-1">
                        <Button
                          title="Withdraw"
                          variant="secondary"
                          size="sm"
                          loading={busy}
                          onPress={() => void handleWithdrawListing(v)}
                        />
                      </View>
                    )}
                    <View className="flex-1">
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
                  color={item.danger ? "#DC2626" : "#0F172A"}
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

      {listingEditor ? <ListingEditor {...listingEditor} onClose={() => setListingEditor(null)} onSaved={loadProfileData} /> : null}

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
  accountEmail: { color: "#E3EDE6", fontSize: 13 },
  accountBadges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  accountActions: { flexDirection: "row", gap: 8 },
  stackedActions: { flexDirection: "column" },
  accountAction: { flex: 1, minWidth: 0 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 },
  stat: { flexGrow: 1, flexBasis: 0, alignItems: "center", justifyContent: "center", gap: 2, paddingHorizontal: 4, paddingVertical: 10, backgroundColor: Market.surface, borderWidth: 1, borderColor: Market.line, borderRadius: 12 },
  compactStat: { flexBasis: "46%" },
  statValue: { color: Market.ink, fontSize: 20, fontWeight: "800" },
  statLabel: { color: Market.muted, fontSize: 10, textAlign: "center", fontWeight: "700" },
});
