import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { bookingService } from "@/services/booking.service";
import { paymentService } from "@/services/payment.service";
import { auctionService } from "@/services/auction.service";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/Badge";
import { VehicleCard } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastBanner";
import {
  AnimatedSegmentedControl,
  FadeInSlide,
  PulseBeacon,
  VehicleCardSkeleton,
} from "@/components/motion/MotionPrimitives";
import type { Auction } from "@/types";
import { formatCompactINR, formatINR, formatTimeLeft } from "@/utils/formatters";
import { NativePressable } from "@/components/ui/NativePressable";
import { Market } from "@/constants/marketplace";

type ScopeTab = "market" | "watching" | "won";
type StatusFilter = "all" | "live" | "upcoming" | "ended";
type VehicleTypeFilter = "all" | "car" | "bike";

export default function AuctionScreen() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [scopeTab, setScopeTab] = useState<ScopeTab>("market");
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [liveState, setLiveState] = useState<{
    isRunning: boolean;
    itemName?: string;
    currentBid?: number;
    serverConnected?: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deposits, setDeposits] = useState(false);
  const [action, setAction] = useState<{ auction: Auction; kind: "bid" | "book"; amount: number }>();
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let active = true;
    void paymentService.getConfig().then(({ data }) => {
      if (active) setDeposits(data?.bookingDeposits === "demo" || data?.bookingDeposits === "live");
    });
    return () => { active = false; };
  }, []);

  const latestLoad = useRef(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState<VehicleTypeFilter>("all");

  const loadData = useCallback(async () => {
    const load = ++latestLoad.current;
    try {
      setError(null);
      const [aucRes, liveRes] = await Promise.all([
        scopeTab === "watching" && isAuthenticated
          ? auctionService.getWatchedAuctions()
          : scopeTab === "won" && isAuthenticated
            ? auctionService.getWonAuctions()
            : auctionService.getAuctions({ limit: 40 }),
        auctionService.getLiveAuctionState(),
      ]);

      if (load !== latestLoad.current) return;
      if (aucRes.success && Array.isArray(aucRes.data)) {
        setAuctions(aucRes.data.filter((auction) => Boolean(auction.vehicle)));
      } else {
        setAuctions([]);
        setError(aucRes.error || "Could not load auctions.");
      }

      if (liveRes.success && liveRes.data) {
        setLiveState(liveRes.data);
      }
    } catch (e: any) {
      if (load !== latestLoad.current) return;
      setError(e?.message || "Failed to load auctions.");
      setAuctions([]);
    } finally {
      if (load === latestLoad.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [scopeTab, isAuthenticated]);

  useEffect(() => {
    if ((scopeTab === "watching" || scopeTab === "won") && !isAuthenticated) {
      setAuctions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    void loadData();
    return () => { latestLoad.current += 1; };
  }, [scopeTab, isAuthenticated, loadData]);

  const filteredAuctions = useMemo(() => {
    let list = auctions;

    if (searchTerm.trim()) {
      const term = searchTerm.trim().toLowerCase();
      list = list.filter((a) => {
        const v = a.vehicle;
        if (!v) return false;
        return (
          v.title?.toLowerCase().includes(term) ||
          v.brand?.toLowerCase().includes(term) ||
          v.model?.toLowerCase().includes(term) ||
          v.city?.toLowerCase().includes(term)
        );
      });
    }

    if (scopeTab === "market" && statusFilter !== "all") {
      list = list.filter((a) => a.status === statusFilter);
    }

    if (vehicleTypeFilter !== "all") {
      list = list.filter((a) => a.vehicle?.vehicleType === vehicleTypeFilter);
    }

    return list;
  }, [auctions, searchTerm, scopeTab, statusFilter, vehicleTypeFilter]);

  const selectAction = (auction: Auction, kind: "bid" | "book") => {
    if (!isAuthenticated) {
      router.push("/auth");
      return;
    }
    setActionError("");
    setAction({
      auction, kind, amount: kind === "book" ? 1_000
        : (auction.currentBid || auction.startingPrice) + Math.max(10_000, auction.bidIncrement || 0),
    });
  };

  const confirmAction = async () => {
    if (!action || actionBusy) return;
    setActionBusy(true);
    setActionError("");
    const result = action.kind === "bid" ? await auctionService.placeBid(action.auction.id, action.amount)
      : await bookingService.createBooking({ vehicleId: action.auction.vehicleId || action.auction.vehicle?.id || "", bookingType: "book", depositAmount: action.amount });
    setActionBusy(false);
    if (!result.success) {
      setActionError(result.error || "Could not complete this action.");
      if (action.kind === "bid") void loadData();
      return;
    }
    setAction(undefined);
    showToast(action.kind === "bid" ? "Bid placed" : "Reservation confirmed", undefined, "success");
    if (action.kind === "book") router.push("/Bookings");
    else void loadData();
  };

  const handleEnterLiveRoom = () => {
    if (!isAuthenticated) {
      showToast("Sign in required", "Sign in from Profile to enter the live room.", "warning");
      router.push("/(drawer)/(tabs)/Profile");
      return;
    }
    router.push("/live-auction");
  };

  return (
    <SafeAreaView className="flex-1 bg-market-canvas" edges={["left", "right"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ width: "100%", maxWidth: 1040, alignSelf: "center", paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadData();
            }}
          />
        }
      >
        <View style={styles.intro}>
          <Text accessibilityRole="header" style={styles.title}>Vehicle auctions</Text>
          <Text style={styles.subtitle}>Browse lots, follow bidding, and track auctions you win.</Text>
        </View>

        <View style={styles.spotlight}>
          <NativePressable accessibilityRole="button" accessibilityLabel="Open auction room"
            onPress={handleEnterLiveRoom} style={({ pressed }) => [styles.room, pressed && { opacity: 0.8 }]}
          >
            <LinearGradient colors={[Market.hero, Market.green]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.roomContent}>
              <View style={styles.roomCopy}>
                <View style={styles.roomStatus}>
                  {liveState?.isRunning ? <PulseBeacon color={Market.primaryLight} size={7} /> : null}
                  <Text style={styles.roomEyebrow}>{liveState?.isRunning ? "Live now" : "Spotlight bidding"}</Text>
                </View>
                <Text style={styles.roomTitle}>
                  {liveState?.isRunning && liveState.itemName ? liveState.itemName : "Spotlight auction room"}
                </Text>
                <Text style={styles.roomDetails}>
                  {liveState?.isRunning && liveState.currentBid
                    ? `Current bid: ${formatCompactINR(liveState.currentBid)}`
                    : "Join short, timed auctions."}
                </Text>
              </View>
              <Ionicons name="arrow-forward" aria-hidden allowFontScaling={false} size={22} color={Market.primaryLight} />
            </LinearGradient>
          </NativePressable>
        </View>

        {/* Scope Tabs */}
        <View className="px-4 mb-3">
          <AnimatedSegmentedControl
            value={scopeTab}
            onChange={(next) => {
              if ((next === "watching" || next === "won") && !isAuthenticated) {
                showToast("Sign in required", "Sign in to view your watched or won lots.", "warning");
                return;
              }
              setScopeTab(next);
            }}
            options={[
              { value: "market", label: "Marketplace" },
              { value: "watching", label: "Watching" },
              { value: "won", label: "Won" },
            ]}
          />
        </View>

        {/* Search & Filters */}
        <View className="px-4 mb-4">
          <View style={styles.searchField}>
            <View pointerEvents="none" style={styles.searchIcon}>
              <Ionicons aria-hidden name="search" size={18} color="#64748B" />
            </View>
            <TextInput
              accessibilityLabel="Search auctions"
              placeholder="Search by model, brand, or city"
              placeholderTextColor="#64748B"
              value={searchTerm}
              onChangeText={setSearchTerm}
              style={styles.searchInput}
            />
          </View>

          {scopeTab === "market" ? (
            <View style={styles.filters}>
              {(["all", "live", "upcoming", "ended"] as StatusFilter[]).map((st) => {
                const active = statusFilter === st;
                return (
                  <Pressable
                    key={st}
                    accessibilityRole="button"
                    aria-pressed={active}
                    onPress={() => setStatusFilter(st)}
                    className={`px-3.5 py-2 min-h-[44px] justify-center rounded-full border ${
                      active ? "bg-slate-900 border-slate-900" : "bg-white border-slate-200"
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold capitalize ${
                        active ? "text-white" : "text-slate-600"
                      }`}
                    >
                      {st === "all" ? "All Status" : st}
                    </Text>
                  </Pressable>
                );
              })}
              {(["car", "bike"] as VehicleTypeFilter[]).map((vt) => {
                const active = vehicleTypeFilter === vt;
                return (
                  <Pressable
                    key={vt}
                    accessibilityRole="button"
                    aria-pressed={active}
                    onPress={() => setVehicleTypeFilter(active ? "all" : vt)}
                    className={`px-3.5 py-2 min-h-[44px] justify-center rounded-full border ${
                      active ? "bg-market-primary border-market-primary" : "bg-white border-slate-200"
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold capitalize ${
                        active ? "text-white" : "text-slate-600"
                      }`}
                    >
                      {vt}s only
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        {/* Auction List */}
        <View className="px-4">
          {loading ? (
            <>
              <VehicleCardSkeleton />
              <VehicleCardSkeleton />
            </>
          ) : error ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="Could not load auctions"
              description="Check your connection and try again."
              actionLabel="Retry"
              onAction={() => {
                setLoading(true);
                void loadData();
              }}
            />
          ) : filteredAuctions.length === 0 ? (
            <EmptyState
              icon="hammer-outline"
              title="No auctions found"
              description={
                scopeTab === "watching"
                  ? "Tap Watch inside any auction room to track it here."
                  : scopeTab === "won"
                    ? "Auctions you win will appear here."
                    : "Try clearing filters or check back soon for new lots."
              }
              actionLabel={searchTerm || statusFilter !== "all" || vehicleTypeFilter !== "all" ? "Clear Filters" : undefined}
              onAction={
                searchTerm || statusFilter !== "all" || vehicleTypeFilter !== "all"
                  ? () => {
                      setSearchTerm("");
                      setStatusFilter("all");
                      setVehicleTypeFilter("all");
                    }
                  : undefined
              }
            />
          ) : (
            filteredAuctions.map((auction, idx) => {
              const vehicle = auction.vehicle;
              if (!vehicle) return null;
              const currentPrice = auction.currentBid || auction.startingPrice;

              return (
                <FadeInSlide key={auction.id} index={idx} style={{ marginBottom: 12 }}>
                  <VehicleCard
                    id={auction.id}
                    title={vehicle.title}
                    price={currentPrice}
                    year={vehicle.year}
                    fuelType={vehicle.fuelType || ""}
                    transmission={vehicle.transmission || ""}
                    kilometers={vehicle.kilometersDriven}
                    location={vehicle.city}
                    images={vehicle.images || []}
                    isAuction
                    auctionStatus={auction.status}
                    onPress={() =>
                      router.push({
                        pathname: "/auction/[id]",
                        params: { id: auction.id },
                      })
                    }
                  />
                  <View className="flex-row items-center justify-between px-2 -mt-2 mb-3">
                    <View className="flex-row items-center gap-2">
                      <Badge
                        label={auction.status}
                        live={auction.status === "live"}
                        tone={
                          auction.status === "live"
                            ? "danger"
                            : auction.status === "upcoming"
                              ? "info"
                              : "neutral"
                        }
                      />
                      <Text className="text-xs font-semibold text-slate-500">
                        {auction.status === "ended"
                          ? "Ended"
                          : `Ends in ${formatTimeLeft(auction.endTime)}`}
                      </Text>
                    </View>
                    <Text className="text-xs font-bold text-slate-700">
                      {auction.totalBids} bid{auction.totalBids === 1 ? "" : "s"}
                    </Text>
                  </View>
                  <View className="flex-row flex-wrap gap-2 px-2 pb-2">
                    <Button title="View vehicle" variant="secondary" size="sm" onPress={() => router.push({
                      pathname: "/components/VechicleDetails", params: { id: vehicle.id },
                    })} />
                    {auction.status === "live" ? <Button title="Quick bid" size="sm" onPress={() => selectAction(auction, "bid")} /> : null}
                    {deposits && auction.status !== "ended" && (!vehicle.saleStatus || vehicle.saleStatus === "available") ? (
                      <Button title="Reserve ₹1,000" variant="secondary" size="sm" onPress={() => selectAction(auction, "book")} />
                    ) : null}
                  </View>
                </FadeInSlide>
              );
            })
          )}
        </View>
      </ScrollView>
      {action ? <ConfirmDialog visible title={action.kind === "bid" ? "Confirm your bid" : "Reserve vehicle"}
        description={`${action.auction.vehicle?.title || "Auction vehicle"} · ${formatINR(action.amount)}`}
        confirmLabel={action.kind === "bid" ? "Place bid" : "Reserve"} loading={actionBusy}
        onCancel={() => { if (!actionBusy) setAction(undefined); }} onConfirm={() => void confirmAction()}>
        {actionError ? <Text accessibilityRole="alert" className="text-red-800">{actionError}</Text> : null}
      </ConfirmDialog> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  searchField: { minHeight: 48, flexDirection: "row", borderWidth: 1, borderColor: Market.line, borderRadius: 14, backgroundColor: Market.surface },
  searchIcon: { position: "absolute", left: 12, top: 0, bottom: 0, justifyContent: "center" },
  searchInput: { flex: 1, minWidth: 0, minHeight: 46, paddingLeft: 40, paddingRight: 12, paddingVertical: 8, fontSize: 14, color: Market.ink },
  filters: { marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  intro: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, gap: 4 },
  title: { fontSize: 29, color: Market.ink, fontWeight: "800", letterSpacing: -0.7 },
  subtitle: { fontSize: 14, color: Market.muted },
  spotlight: { paddingHorizontal: 16, marginBottom: 14 },
  room: { overflow: "hidden", borderRadius: 16, backgroundColor: Market.hero },
  roomContent: { flexDirection: "row", minHeight: 96, alignItems: "center", gap: 12, padding: 14 },
  roomCopy: { flex: 1, minWidth: 0, gap: 3 },
  roomStatus: { flexDirection: "row", alignItems: "center", gap: 6 },
  roomEyebrow: { color: Market.primaryLight, fontSize: 12, fontWeight: "700" },
  roomTitle: { color: Market.surface, fontSize: 18, fontWeight: "800" },
  roomDetails: { color: "#D3E3D8", fontSize: 13 },
});
