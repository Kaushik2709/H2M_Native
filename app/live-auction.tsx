import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { API_WS_BASE } from "@/config/api";
import { useAuth } from "@/contexts/AuthContext";
import { auctionService } from "@/services/auction.service";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/ToastBanner";
import {
  FadeInSlide,
  PulseBeacon,
  ScalePressable,
} from "@/components/motion/MotionPrimitives";
import { formatCountdown, formatINR, triggerHaptic } from "@/utils/formatters";

interface LiveAuctionState {
  isRunning: boolean;
  itemName?: string;
  currentBid: number;
  currentBidder?: string;
  timeLeft: number;
  serverConnected: boolean;
  connectedClients: number;
}

export default function LiveAuctionScreen() {
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [state, setState] = useState<LiveAuctionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [bidAmount, setBidAmount] = useState("");
  const [startingName, setStartingName] = useState("");
  const [startingPrice, setStartingPrice] = useState("");
  const [isPlacingBid, setIsPlacingBid] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [socketConnected, setSocketConnected] = useState(false);
  const version = useRef(0);

  const isAdmin = user?.userType === "admin";

  const fetchState = useCallback(async () => {
    const atStart = version.current;
    try {
      const res = await auctionService.getLiveAuctionState();
      if (res.success && res.data) {
        const raw = res.data as any;
        setState((previous) => {
          if (previous && atStart !== version.current) {
            return { ...previous, serverConnected: Boolean(raw.serverConnected), connectedClients: Number(raw.connectedClients ?? 0) };
          }
          return {
            isRunning: Boolean(raw.isRunning),
            itemName: raw.itemName || "",
            currentBid: Number(raw.currentBid || 0),
            currentBidder: raw.currentBidder || raw.highestBidder || "",
            timeLeft: Number(raw.timeLeft ?? raw.timeRemaining ?? 0),
            serverConnected: Boolean(raw.serverConnected),
            connectedClients: Number(raw.connectedClients ?? 0),
          };
        });
      } else setState((previous) => previous && { ...previous, serverConnected: false });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState();
    const interval = setInterval(() => {
      void fetchState();
    }, 5000);
    return () => clearInterval(interval);
  }, [fetchState]);

  useEffect(() => {
    let active = true;
    let socket: WebSocket | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = 2_000;
    const reconnect = () => {
      if (!active) return;
      setSocketConnected(false);
      timer = setTimeout(connect, delay);
      delay = Math.min(delay * 2, 30_000);
    };
    const connect = () => {
      if (!active) return;
      try {
        socket = new WebSocket(`${API_WS_BASE}/ws/auction`);
        socket.onopen = () => {
          if (!active) return;
          delay = 2_000;
          setSocketConnected(true);
        };
        socket.onmessage = ({ data }) => {
          if (!active) return;
          try {
            const event = JSON.parse(String(data));
            if (!["auction_state", "auction_update", "auction_end"].includes(event.type) || !event.data) return;
            const update: Partial<LiveAuctionState> = event.data;
            version.current += 1;
            setState((previous) => ({
              isRunning: event.type !== "auction_end" && (update.isRunning ?? previous?.isRunning ?? false),
              itemName: update.itemName ?? previous?.itemName,
              currentBid: update.currentBid ?? previous?.currentBid ?? 0,
              currentBidder: update.currentBidder ?? previous?.currentBidder,
              timeLeft: event.type === "auction_end" ? 0 : update.timeLeft ?? previous?.timeLeft ?? 0,
              serverConnected: update.serverConnected ?? previous?.serverConnected ?? false,
              connectedClients: previous?.connectedClients ?? 0,
            }));
          } catch {
            // The periodic HTTP refresh covers malformed frames.
          }
        };
        socket.onclose = reconnect;
      } catch {
        reconnect();
      }
    };
    setSocketConnected(false);
    connect();
    return () => { active = false; clearTimeout(timer); socket?.close(); };
  }, [connectionAttempt]);

  const submitLiveBid = async (amount: number) => {
    if (!isAuthenticated) {
      showToast("Sign in required", "Please sign in to place a live bid.", "warning");
      return;
    }
    if (!state?.serverConnected || !state.isRunning) {
      showToast("No active auction", "Wait for the next spotlight auction.", "warning");
      return;
    }
    const minBid = (state.currentBid || 0) + 1000;
    if (!Number.isFinite(amount) || amount < minBid) {
      showToast("Bid too low", `Minimum bid is ${formatINR(minBid)}.`, "warning");
      return;
    }

    try {
      setIsPlacingBid(true);
      const res = await auctionService.placeLiveBid(amount);
      if (res.success) {
        triggerHaptic("success");
        setBidAmount("");
        showToast("Live bid accepted!", formatINR(amount), "success");
        void fetchState();
      } else {
        showToast("Bid rejected", res.error || "Unable to place bid.", "error");
      }
    } finally {
      setIsPlacingBid(false);
    }
  };

  const handleStartAuction = async () => {
    if (!startingName.trim()) {
      showToast("Missing item", "Enter vehicle or lot name.", "warning");
      return;
    }
    const price = parseInt(startingPrice, 10) || 100000;
    try {
      setIsStarting(true);
      const res = await auctionService.startLiveAuction(startingName.trim(), price);
      if (res.success) {
        setStartingName("");
        setStartingPrice("");
        showToast("Spotlight started", `${startingName.trim()} is now live!`, "success");
        void fetchState();
      } else {
        showToast("Could not start", res.error || "Failed to start spotlight.", "error");
      }
    } finally {
      setIsStarting(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-slate-950 items-center justify-center">
        <ActivityIndicator size="large" color="#92C2FC" />
        <Text className="mt-3 text-slate-300 font-semibold">
          Connecting to spotlight floor…
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-slate-950" edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        <FadeInSlide index={0} className="flex-row flex-wrap gap-2 items-center justify-between mb-5">
          <View>
            <Text className="text-[11px] font-extrabold text-market-primary-light tracking-widest uppercase">
              LIVE AUCTION
            </Text>
            <Text className="text-2xl font-black text-white mt-0.5">
              60s spotlight
            </Text>
          </View>
          <View className="items-end">
            <View className="flex-row items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-full">
              <PulseBeacon color={state?.serverConnected ? "#34D399" : "#EF4444"} size={6} />
              <Text className="text-xs font-bold text-slate-200">
                {state?.serverConnected ? socketConnected ? "Live updates" : "Polling" : "Offline"}
              </Text>
            </View>
            <Text className="text-[10px] text-slate-400 mt-1">
              {state?.connectedClients ?? 0} active watchers
            </Text>
          </View>
        </FadeInSlide>

        {(!state?.serverConnected || !socketConnected) ? <View className="mb-4">
          <Button title="Retry live connection" variant="secondary" onPress={() => {
            setConnectionAttempt((previous) => previous + 1);
            void fetchState();
          }} />
        </View> : null}
        {/* Spotlight Card */}
        <FadeInSlide index={1}>
          <LinearGradient
            colors={["#1E293B", "#0F1729"]}
            style={{ borderRadius: 24, padding: 20, borderWidth: 1, borderColor: "#1E293B", marginBottom: 16 }}
          >
            {state?.isRunning ? (
              <>
                <View className="flex-row items-center justify-between mb-4">
                  <Badge label="LIVE SPOTLIGHT" live tone="danger" />
                  <Text className="text-3xl font-mono font-black text-rose-400">
                    {formatCountdown(state.timeLeft)}
                  </Text>
                </View>

                <Text className="text-2xl font-black text-white">
                  {state.itemName || "Spotlight Vehicle"}
                </Text>
                <Text className="text-xs text-slate-400 mt-1">
                  Leading bidder: {state.currentBidder || "No bids yet"}
                </Text>

                <View className="mt-5 pt-4 border-t border-slate-800">
                  <Text className="text-[10px] font-bold text-slate-400 tracking-widest uppercase">
                    CURRENT BID
                  </Text>
                  <Text className="text-4xl font-black text-emerald-400 mt-1">
                    {formatINR(state.currentBid)}
                  </Text>
                </View>
              </>
            ) : (
              <View className="py-6 items-center">
                <Badge
                  label={state?.serverConnected ? "STANDBY" : "OFFLINE"}
                  tone={state?.serverConnected ? "info" : "danger"}
                />
                <Text className="text-lg font-extrabold text-white mt-3">
                  No spotlight auction running
                </Text>
                <Text className="text-xs text-slate-400 mt-1 text-center leading-5">
                  When an admin launches a 60-second spotlight lot, bids stream here live.
                </Text>
              </View>
            )}
          </LinearGradient>
        </FadeInSlide>

        {/* Bid Console */}
        <FadeInSlide index={2}>
          <View className="bg-slate-900 border border-slate-800 rounded-3xl p-5 mb-4">
            <Text className="text-sm font-extrabold text-white mb-3">Quick Bid</Text>
            <View className="flex-row flex-wrap gap-2 mb-4">
              {[1000, 5000, 10000].map((inc) => {
                const target = (state?.currentBid || 0) + inc;
                return (
                  <ScalePressable
                    key={inc}
                    disabled={!state?.serverConnected || !state.isRunning || isPlacingBid}
                    onPress={() => void submitLiveBid(target)}
                    className="bg-market-primary/20 border border-market-primary/40 rounded-xl min-h-[44px] justify-center px-3.5 py-2.5"
                  >
                    <Text className="text-xs font-extrabold text-market-primary-light">
                      +₹{(inc / 1000).toFixed(0)}k ({formatINR(target)})
                    </Text>
                  </ScalePressable>
                );
              })}
            </View>

            <View className="flex-row items-center gap-2.5">
              <TextInput
                keyboardType="number-pad"
                value={bidAmount}
                onChangeText={setBidAmount}
                placeholder={`Min ${formatINR((state?.currentBid || 0) + 1000)}`}
                placeholderTextColor="#64748B"
                accessibilityLabel="Bid amount"
                className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3.5 text-white font-bold"
              />
              <Button
                title="Bid"
                variant="primary"
                loading={isPlacingBid}
                disabled={!state?.serverConnected || !state?.isRunning}
                onPress={() => void submitLiveBid(parseInt(bidAmount, 10))}
              />
            </View>
          </View>
        </FadeInSlide>

        {/* Admin Start Controls */}
        {isAdmin ? (
          <FadeInSlide index={3}>
            <View className="bg-slate-900 border border-slate-800 rounded-3xl p-5">
              <Text className="text-sm font-extrabold text-white mb-3">
                Admin: Launch 60s Spotlight
              </Text>
              <TextInput
                placeholder="Vehicle title (e.g. 2023 BMW M340i)"
                placeholderTextColor="#64748B"
                value={startingName}
                onChangeText={setStartingName}
                className="bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-white mb-3"
              />
              <TextInput
                placeholder="Starting price (₹)"
                placeholderTextColor="#64748B"
                keyboardType="number-pad"
                value={startingPrice}
                onChangeText={setStartingPrice}
                className="bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-white mb-4"
              />
              <Button
                title="Start Spotlight Auction"
                variant="primary"
                loading={isStarting}
                disabled={!state?.serverConnected}
                onPress={handleStartAuction}
              />
            </View>
          </FadeInSlide>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
