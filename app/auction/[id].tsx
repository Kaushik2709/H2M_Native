import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { auctionService } from "@/services/auction.service";
import { useAuctionSocket } from "@/hooks/useAuctionSocket";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/components/ui/ToastBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  AnimatedProgressBar,
  FadeInSlide,
  PulseBeacon,
  ScalePressable,
  ShimmerBlock,
} from "@/components/motion/MotionPrimitives";
import type { Auction, Bid } from "@/types";
import {
  formatCountdown,
  formatINR,
  formatRelativeTime,
  triggerHaptic,
} from "@/utils/formatters";
import { Shadows } from "@/constants/theme";
import { ListingGallery } from "@/components/ui/ListingGallery";

const BID_MULTIPLES = [1, 2, 5];

export default function AuctionDetailScreen() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const compactBid = width / Math.max(fontScale, 1) < 400;
  const galleryWidth = Math.min(width, 1040);
  const goBack = () => { if (router.canGoBack()) router.back(); else router.replace("/Auction"); };
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const auctionId = Array.isArray(params.id) ? params.id[0] : params.id;

  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [auction, setAuction] = useState<Auction | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [loading, setLoading] = useState(true);
  const [bidAmount, setBidAmount] = useState("");
  const [isPlacingBid, setIsPlacingBid] = useState(false);
  const [isBuyingNow, setIsBuyingNow] = useState(false);
  const [confirmBuyNow, setConfirmBuyNow] = useState(false);
  const [watching, setWatching] = useState(false);
  const [watchLoading, setWatchLoading] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);

  const { lastBid, auctionStatus, timer, isConnected } =
    useAuctionSocket(auctionId || null);

  const loadAuction = useCallback(async () => {
    if (!auctionId) return;
    try {
      const [aucRes, bidsRes] = await Promise.all([
        auctionService.getAuction(auctionId),
        auctionService.getBidHistory(auctionId, 1, 50),
      ]);
      if (aucRes.success && aucRes.data) {
        setAuction(aucRes.data);
        const end = new Date(aucRes.data.endTime).getTime();
        setTimeLeft(Math.max(0, Math.floor((end - Date.now()) / 1000)));
      }
      if (bidsRes.success && Array.isArray(bidsRes.data)) {
        setBids(bidsRes.data);
      }
    } catch {
      showToast("Error", "Unable to load auction details.", "error");
    } finally {
      setLoading(false);
    }
  }, [auctionId, showToast]);

  useEffect(() => {
    void loadAuction();
  }, [loadAuction]);

  useEffect(() => {
    if (!auctionId || auction?.status !== "live" || isConnected) return;
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const [details, history] = await Promise.all([
        auctionService.getAuction(auctionId),
        auctionService.getBidHistory(auctionId),
      ]);
      if (!active) return;
      if (details.success && details.data) setAuction(details.data);
      if (history.success && history.data) setBids(history.data);
      timeout = setTimeout(poll, 5000);
    };
    timeout = setTimeout(poll, 5000);
    return () => { active = false; clearTimeout(timeout); };
  }, [auction?.status, auctionId, isConnected]);

  useEffect(() => {
    if (!lastBid) return;
    setAuction((prev) =>
      prev
        ? {
            ...prev,
            currentBid: Math.max(prev.currentBid || 0, lastBid.amount),
            totalBids: prev.totalBids + 1,
          }
        : null
    );
    setBids((prev) => {
      if (prev.some((b) => b.id === lastBid.id)) return prev;
      return [lastBid, ...prev];
    });
  }, [lastBid]);

  useEffect(() => {
    if (auctionStatus) {
      setAuction((prev) => (prev ? { ...prev, status: auctionStatus } : null));
    }
  }, [auctionStatus]);

  useEffect(() => {
    if (timer !== null) {
      setTimeLeft(timer);
      return;
    }
    if (!auction) return;
    const interval = setInterval(() => {
      const end = new Date(auction.endTime).getTime();
      setTimeLeft(Math.max(0, Math.floor((end - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(interval);
  }, [auction, timer]);

  const currentPrice = auction ? auction.currentBid || auction.startingPrice : 0;
  const bidIncrement = auction?.bidIncrement || 1000;
  const minBid = currentPrice + bidIncrement;

  const progressPct = useMemo(() => {
    if (!auction?.reservePrice || auction.reservePrice <= auction.startingPrice) return null;
    return Math.max(0, Math.min(100, (currentPrice - auction.startingPrice) / (auction.reservePrice - auction.startingPrice) * 100));
  }, [auction, currentPrice]);

  useEffect(() => {
    setWatching(false);
    if (!auctionId || !isAuthenticated) return;
    let active = true;
    setWatchLoading(true);
    void auctionService.getWatchedAuctions().then((result) => {
      if (!active) return;
      if (result.success && result.data) setWatching(result.data.some((item) => item.id === auctionId));
      setWatchLoading(false);
    });
    return () => { active = false; };
  }, [auctionId, isAuthenticated]);

  const handleToggleWatch = async () => {
    if (!auctionId) return;
    if (!isAuthenticated) {
      showToast("Sign in required", "Sign in to watch this auction.", "warning");
      return;
    }
    if (watchLoading) return;
    setWatchLoading(true);
    triggerHaptic("light");
    try {
      const result = watching ? await auctionService.unwatchAuction(auctionId) : await auctionService.watchAuction(auctionId);
      if (result.success) {
        setWatching(!watching);
        showToast(watching ? "Removed from watchlist" : "Added to watchlist", undefined, "info");
      } else {
        showToast("Could not update watchlist", result.error, "error");
      }
    } finally {
      setWatchLoading(false);
    }
  };

  const submitBidAmount = async (amount: number) => {
    if (!auction || !auctionId || isPlacingBid) return;
    if (!isAuthenticated) {
      showToast("Sign in required", "Please sign in to place a bid.", "warning");
      return;
    }
    if (auction.status !== "live" || new Date(auction.endTime).getTime() <= Date.now()) {
      showToast("Auction not live", "You can only bid on live auctions.", "warning");
      return;
    }
    if (!Number.isSafeInteger(amount) || amount < minBid) {
      showToast("Bid too low", `Minimum bid is ${formatINR(minBid)}.`, "warning");
      return;
    }

    try {
      setIsPlacingBid(true);
      const res = await auctionService.placeBid(auctionId, amount);
      if (res.success && res.data) {
        triggerHaptic("success");
        setAuction(res.data.auction);
        setBids((prev) => [res.data!.bid, ...prev.filter((b) => b.id !== res.data!.bid.id)]);
        setBidAmount("");
        showToast("Bid placed!", `${formatINR(amount)} is now the highest bid.`, "success");
      } else {
        showToast("Bid rejected", res.error || "Unable to place bid.", "error");
      }
    } finally {
      setIsPlacingBid(false);
    }
  };

  const handleBuyNow = async () => {
    if (!auctionId) return;
    try {
      setIsBuyingNow(true);
      const res = await auctionService.buyNow(auctionId);
      setConfirmBuyNow(false);
      if (res.success) {
        triggerHaptic("success");
        showToast("Congratulations!", "You won this vehicle via Buy Now.", "success");
        await loadAuction();
      } else {
        showToast("Buy Now failed", res.error || "Unable to complete Buy Now.", "error");
      }
    } finally {
      setIsBuyingNow(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-market-canvas p-4">
        <ShimmerBlock height={260} borderRadius={24} />
        <ShimmerBlock height={180} borderRadius={24} style={{ marginTop: 16 }} />
        <ShimmerBlock height={200} borderRadius={24} style={{ marginTop: 16 }} />
      </SafeAreaView>
    );
  }

  if (!auction) {
    return (
      <SafeAreaView className="flex-1 bg-market-canvas justify-center px-6">
        <EmptyState
          icon="hammer-outline"
          title="Auction not found"
          description="It may have ended or been removed."
          actionLabel="Back to Auctions"
          onAction={goBack}
        />
      </SafeAreaView>
    );
  }

  const vehicle = auction.vehicle;

  return (
    <SafeAreaView className="flex-1 bg-market-canvas">
      <ScrollView contentContainerStyle={{ width: "100%", maxWidth: 1040, alignSelf: "center", paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <ListingGallery key={auction.id} images={vehicle?.images} width={galleryWidth}>
          <View
            style={{ position: "absolute", top: 0, left: 0, right: 0 }}
          >
            <View className="flex-row items-center justify-between px-4 pt-2">
              <ScalePressable
                accessibilityLabel="Back to auctions"
                onPress={goBack}
                className="w-11 h-11 rounded-full bg-white/90 items-center justify-center"
              >
                <Ionicons name="arrow-back" size={20} color="#0F1729" />
              </ScalePressable>

              <View className="flex-row items-center gap-2">
                <View className="bg-slate-950/80 px-3 py-1.5 rounded-full flex-row items-center gap-1.5">
                  <PulseBeacon color={isConnected ? "#34D399" : "#F59E0B"} size={6} />
                  <Text className="text-[10px] font-extrabold text-white tracking-wider">
                    {auction.status === "live" ? (isConnected ? "LIVE SYNC" : "AUTO-REFRESH") : "AUCTION"}
                  </Text>
                </View>
                <ScalePressable
                  accessibilityLabel={watching ? "Remove from watchlist" : "Add to watchlist"}
                  disabled={watchLoading}
                  onPress={handleToggleWatch}
                  className="w-11 h-11 rounded-full bg-white/90 items-center justify-center"
                >
                  <Ionicons
                    name={watching ? "eye" : "eye-outline"}
                    size={20}
                    color={watching ? "#2463EB" : "#0F1729"}
                  />
                </ScalePressable>
              </View>
            </View>
          </View>
        </ListingGallery>

        <View className="mx-4 -mt-4 bg-white border border-market-line rounded-2xl px-4 py-4">
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <Text accessibilityRole="header" className="flex-shrink text-2xl font-extrabold tracking-tight text-market-ink">
              {vehicle?.title || "Auction details"}
            </Text>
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
          </View>
          {vehicle?.city ? <Text className="text-sm text-market-muted mt-1">{vehicle.city}</Text> : null}
        </View>

        {/* Live Telemetry Card */}
        <FadeInSlide index={0} className="px-4 mt-4">
          <LinearGradient
            colors={["#0F1729", "#2463EB"]}
            style={[Shadows.lg, { borderRadius: 24, padding: 18 }]}
          >
            <View className="flex-row flex-wrap items-center justify-between gap-3">
              <View>
                <Text className="text-[10px] font-bold text-white tracking-widest uppercase">
                  {auction.totalBids > 0 ? "Highest bid" : "Starting price"}
                </Text>
                <Text className="text-3xl font-black text-white mt-1">
                  {formatINR(currentPrice)}
                </Text>
              </View>
              <View className={compactBid ? "w-full flex-row flex-wrap items-center justify-between gap-1" : "items-end"}>
                <Text className="text-[10px] font-bold text-white tracking-widest uppercase">
                  {auction.status === "ended" ? "STATUS" : "TIME LEFT"}
                </Text>
                <Text className="text-2xl font-mono font-black text-white mt-1">
                  {auction.status === "ended" ? "ENDED" : formatCountdown(timeLeft)}
                </Text>
              </View>
            </View>

            <View className="mt-4">
              {progressPct !== null ? (
                <AnimatedProgressBar percentage={progressPct} height={7} trackColor="#FFFFFF20" fillColor="#92C2FC" />
              ) : null}
              <View className="flex-row flex-wrap justify-between gap-2 mt-2">
                <Text className="text-[11px] text-white">
                  Start: {formatINR(auction.startingPrice)}
                </Text>
                <Text className="text-[11px] text-white font-bold">
                  {auction.totalBids} bids • {auction.watchersCount || 0} watching
                </Text>
              </View>
            </View>
          </LinearGradient>
        </FadeInSlide>

        {/* Bidding Console */}
        {auction.status === "live" ? (
          <FadeInSlide index={1} className="px-4 mt-4">
            <View className="bg-white rounded-3xl p-5 border border-slate-100" style={Shadows.md}>
              <Text className="text-base font-black text-slate-900">Place Your Bid</Text>
              <Text className="text-xs text-slate-500 mt-0.5">
                Minimum next bid: {formatINR(minBid)}
              </Text>

              {/* Quick Increment Chips */}
              <View className="flex-row flex-wrap gap-2 mt-4">
                {BID_MULTIPLES.map((multiple) => {
                  const target = currentPrice + multiple * bidIncrement;
                  return (
                    <ScalePressable
                      key={multiple}
                      disabled={isPlacingBid}
                      onPress={() => void submitBidAmount(target)}
                      className="bg-market-light border border-market-light rounded-xl px-3.5 py-2.5"
                    >
                      <Text className="text-xs font-extrabold text-market-primary-strong">
                        {formatINR(target)}
                      </Text>
                    </ScalePressable>
                  );
                })}
              </View>

              <View className="flex-row items-center gap-2.5 mt-4">
                <View className="flex-1 flex-row items-center bg-slate-50 border border-slate-200 rounded-2xl px-4 h-13">
                  <Text className="text-base font-bold text-slate-900 mr-1">₹</Text>
                  <TextInput
                    accessibilityLabel="Bid amount"
                    keyboardType="number-pad"
                    value={bidAmount}
                    onChangeText={setBidAmount}
                    placeholder={String(minBid)}
                    placeholderTextColor="#94A3B8"
                    className="flex-1 text-base font-extrabold text-slate-900 py-3"
                  />
                </View>
                <Button
                  title="Bid"
                  variant="dark"
                  loading={isPlacingBid}
                  onPress={() => void submitBidAmount(Number(bidAmount.trim()))}
                />
              </View>

              {auction.buyNowPrice ? (
                <View className="mt-4 pt-4 border-t border-slate-100">
                  <Button
                    title={`Buy Now Instantly • ${formatINR(auction.buyNowPrice)}`}
                    variant="primary"
                    leftIcon="flash"
                    loading={isBuyingNow}
                    onPress={() => {
                      if (!isAuthenticated) {
                        showToast("Sign in required", "Sign in to Buy Now.", "warning");
                        return;
                      }
                      setConfirmBuyNow(true);
                    }}
                  />
                </View>
              ) : null}
            </View>
          </FadeInSlide>
        ) : null}

        {/* Inspection Report (if present) */}
        {auction.inspectionReport && Object.keys(auction.inspectionReport).length > 0 ? (
          <FadeInSlide index={2} className="px-4 mt-4">
            <View className="bg-white rounded-3xl p-5 border border-slate-100" style={Shadows.sm}>
              <Text className="text-base font-black text-slate-900 mb-3">
                Inspection Summary
              </Text>
              <View className="gap-2">
                {Object.entries(auction.inspectionReport).map(([k, v]) => (
                  <View
                    key={k}
                    className="flex-row justify-between py-2 border-b border-slate-100"
                  >
                    <Text className="text-xs font-semibold text-slate-500 capitalize">
                      {k.replace(/([A-Z])/g, " $1")}
                    </Text>
                    <Text className="text-xs font-bold text-slate-900">{String(v)}</Text>
                  </View>
                ))}
              </View>
            </View>
          </FadeInSlide>
        ) : null}

        {/* Bid History Feed */}
        <FadeInSlide index={3} className="px-4 mt-4">
          <View className="bg-white rounded-3xl p-5 border border-slate-100" style={Shadows.sm}>
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-base font-black text-slate-900">Bid History</Text>
              <Text className="text-xs font-bold text-slate-400">
                {bids.length} recorded
              </Text>
            </View>

            {bids.length === 0 ? (
              <Text className="text-sm text-slate-500 py-3">
                No bids yet. Be the first to open bidding!
              </Text>
            ) : (
              bids.map((b, idx) => (
                <View
                  key={b.id || `${b.amount}-${idx}`}
                  className="flex-row items-center justify-between py-3 border-b border-slate-100"
                >
                  <View className="flex-row items-center gap-3">
                    <View
                      className={`w-8 h-8 rounded-full items-center justify-center ${
                        idx === 0 || b.isWinning ? "bg-emerald-100" : "bg-slate-100"
                      }`}
                    >
                      <Ionicons
                        name={idx === 0 || b.isWinning ? "trophy" : "person"}
                        size={14}
                        color={idx === 0 || b.isWinning ? "#059669" : "#64748B"}
                      />
                    </View>
                    <View>
                      <Text className="text-sm font-bold text-slate-900">
                        {b.bidder
                          ? `${b.bidder.firstName || ""} ${b.bidder.lastName || ""}`.trim() ||
                            b.bidder.email ||
                            "Bidder"
                          : "Verified Bidder"}
                      </Text>
                      <Text className="text-[11px] text-slate-400">
                        {formatRelativeTime(b.createdAt)}
                      </Text>
                    </View>
                  </View>
                  <View className="items-end">
                    <Text className="text-sm font-black text-slate-900">
                      {formatINR(b.amount)}
                    </Text>
                    {idx === 0 || b.isWinning ? (
                      <Text className="text-[10px] font-extrabold text-emerald-600 uppercase">
                        Leading
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </View>
        </FadeInSlide>
      </ScrollView>

      {auction.buyNowPrice ? (
        <ConfirmDialog
          visible={confirmBuyNow}
          title="Confirm Buy Now"
          description={`Purchase ${vehicle?.title || "this vehicle"} immediately for ${formatINR(
            auction.buyNowPrice
          )}? This ends the auction immediately.`}
          confirmLabel="Confirm Purchase"
          loading={isBuyingNow}
          onConfirm={() => void handleBuyNow()}
          onCancel={() => setConfirmBuyNow(false)}
        />
      ) : null}
    </SafeAreaView>
  );
}
