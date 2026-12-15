// AuctionRoomWithTailwind.tsx
import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { auctionService, Auction, Bid } from "../../services/auction.service";
import { useAuctionSocket } from "../../hooks/useAuctionSocket";


const AuctionRoom = () => {
  const { id } = useLocalSearchParams() as { id?: string };

  const [auction, setAuction] = useState<Auction | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [bidAmount, setBidAmount] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isPlacingBid, setIsPlacingBid] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [activeTab, setActiveTab] = useState("details");
  const router = useRouter();

  const { lastBid, auctionStatus, timer, isConnected, sendBid } =
    useAuctionSocket(id || null);

  useEffect(() => {
    if (id) {
      fetchAuctionDetails(id);
      fetchBidHistory(id);
    }
  }, [id]);

  // Update auction state from socket
  useEffect(() => {
    if (lastBid) {
      setAuction((prev) =>
        prev ? { ...prev, currentBid: lastBid.amount } : null,
      );
      setBids((prev) => [lastBid, ...prev]);
    }
  }, [lastBid]);

  useEffect(() => {
    if (auctionStatus) {
      setAuction((prev) => (prev ? { ...prev, status: auctionStatus } : null));
    }
  }, [auctionStatus]);

  useEffect(() => {
    if (timer !== null) {
      setTimeLeft(timer);
    } else if (auction) {
      const now = Date.now();
      const end = new Date(auction.endTime).getTime();
      const diff = Math.max(0, Math.floor((end - now) / 1000));
      setTimeLeft(diff);
    }
  }, [timer, auction]);

  useEffect(() => {
    if (!auction) return;
    const interval = setInterval(() => {
      if (timer === null) {
        // Only run internal timer if socket timer is not available
        const now = Date.now();
        const end = new Date(auction.endTime).getTime();
        const diff = Math.max(0, Math.floor((end - now) / 1000));
        setTimeLeft(diff);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [auction, timer]);

  const fetchAuctionDetails = async (auctionId: string) => {
    if (!auctionId) return;
    setLoading(true);
    try {
      const response = await auctionService.getAuction(auctionId);
      if (response?.success && response.data) {
        setAuction(response.data);
      } else {
        Alert.alert(
          "Auction Not Found",
          response.error || "The requested auction could not be found.",
          [{ text: "OK", onPress: () => router.push("/(drawer)/(tabs)/Auction") }],
        );
      }
    } catch (err) {
      console.warn(err);
      Alert.alert(
        "Error",
        "Something went wrong while fetching auction details",
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchBidHistory = async (auctionId: string) => {
    try {
      const response = await auctionService.getBidHistory(auctionId);
      if (response?.success && response.data) {
        setBids(response.data);
      }
    } catch (err) {
      console.warn("Error fetching bid history:", err);
    }
  };

  const currentPrice = auction?.currentBid || auction?.startingPrice || 0;
  const increment = auction?.bidIncrement || 1000;
  const minimum = currentPrice + increment;
  const val = Number(bidAmount);
  const canBid = Number.isSafeInteger(val) && val >= minimum && !isPlacingBid;

  const handlePlaceBid = async () => {
    if (!auction || !canBid) return;
    setIsPlacingBid(true);
    try {
      const response = await auctionService.placeBid(auction.id, val);

      if (response?.success && response.data) {
        Alert.alert(
          "Success",
          `Your bid of ₹${val.toLocaleString()} has been placed`,
        );

        // Update auction with new data from response
        if (response.data?.auction) {
          setAuction(response.data.auction);
        }

        // Update bid in list
        if (response.data?.bid) {
          const newBid = response.data.bid;
          setBids((prev) => {
            const exists = prev.some((b) => b.id === newBid.id);
            let next;
            if (exists) {
              next = prev.map((b) => (b.id === newBid.id ? newBid : b));
            } else {
              next = [newBid, ...prev];
            }
            next.sort(
              (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime(),
            );
            return next;
          });
        }

        // Refresh bid history to get all updated bids
        await fetchBidHistory(auction.id);
        setBidAmount("");
      } else {
        Alert.alert("Failed", response?.error || "Failed to place bid");
      }
    } catch (err) {
      console.warn(err);
      Alert.alert("Error", "Failed to place bid");
    } finally {
      setIsPlacingBid(false);
    }
  };

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const formatPrice = (price: number) => {
    try {
      return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
      }).format(price);
    } catch (e) {
      return `₹${price.toLocaleString()}`;
    }
  };

  const progressPercentage = useMemo(() => {
    if (!auction || auction.startingPrice <= 0) return 0;
    const pct =
      ((auction.currentBid - auction.startingPrice) / auction.startingPrice) *
      100;
    return Math.min(Math.max(pct, 0), 100);
  }, [auction]);

  if (id && loading) {
    return (
      <SafeAreaView edges={["left", "bottom", "right"]} className="flex-1 justify-center items-center bg-gray-50">
        <ActivityIndicator size="large" />
        <Text className="mt-3 text-gray-600">Loading auction details...</Text>
      </SafeAreaView>
    );
  }

  if (!id || !auction) {
    return (
      <SafeAreaView edges={["left", "bottom", "right"]} className="flex-1 justify-center items-center bg-gray-50">
        <Text className="text-lg font-bold">Auction Not Found</Text>
        <Text className="mt-2 text-gray-500">
          {id ? "The requested auction could not be found." : "Choose an auction to open its bidding room."}
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          className="mt-4 bg-market-primary min-h-[44px] justify-center px-4 py-2 rounded"
          onPress={() => router.replace("/(drawer)/(tabs)/Auction")}
        >
          <Text className="text-white font-semibold">Back to Auctions</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const vehicleId = auction.vehicle?.id || auction.vehicleId;
  const registration = auction.vehicle?.registration;
  const history = [
    ["Service records", registration?.serviceHistoryAvailable == null ? null : registration.serviceHistoryAvailable ? "Available" : "Unavailable"],
    ["Accident history", registration?.accidentHistory == null ? null : registration.accidentHistory ? "Reported" : "None reported"],
    ["Owners", registration?.numberOfOwners],
  ];
  const documents = [
    ["Registration certificate", registration?.rcStatus?.replaceAll("_", " ") || (registration?.rcOnFile ? "On file" : null)],
    ["Insurance", registration?.insuranceType],
    ["Insurance valid until", registration?.insuranceValidUntil],
  ];
  const sellerName = auction.vehicle?.dealer?.dealershipName || auction.vehicle?.dealershipName;
  const sellerRating = auction.vehicle?.dealer?.rating ?? auction.vehicle?.dealerRating;

  return (
    <SafeAreaView edges={["left", "bottom", "right"]} className="flex-1 bg-gray-50">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        className="px-3"
      >
        {/* Header */}
        <View className="bg-white rounded-md mt-3 p-3 flex-row items-center justify-between border border-gray-100">
          <Text className="text-lg font-bold flex-1 mr-2">
            {auction.vehicle?.title || "Auction"}
          </Text>
          <View className="flex-row items-center gap-2">
            <View className="bg-red-500 px-2 py-1 rounded">
              <Text className="text-white font-bold">
                {auction.status?.toUpperCase()}
              </Text>
            </View>
          </View>
        </View>

        {/* Images */}
        <View className="bg-white rounded-md mt-4 overflow-hidden">
          {auction.vehicle?.images?.[currentImageIndex] ? (
            <Image source={{ uri: auction.vehicle.images[currentImageIndex] }}
              style={{ width: "100%", height: 220 }} resizeMode="cover" />
          ) : (
            <View className="bg-market-light h-44 items-center justify-center gap-2">
              <Ionicons name="image-outline" size={30} color="#5E6678" />
              <Text className="text-market-muted font-semibold">Photo unavailable</Text>
            </View>
          )}
          {auction.vehicle?.images && auction.vehicle.images.length > 1 && (
            <View className="flex-row flex-wrap justify-center px-2 py-2 gap-2">
              {auction.vehicle.images.map((img: string, i: number) => (
                <TouchableOpacity
                  key={i}
                  onPress={() => setCurrentImageIndex(i)}
                >
                  <Image
                    source={{ uri: img }}
                    style={{
                      width: 54,
                      height: 44,
                      borderRadius: 6,
                      opacity: i === currentImageIndex ? 1 : 0.6,
                      borderWidth: i === currentImageIndex ? 2 : 0,
                      borderColor:
                        i === currentImageIndex ? "#2463EB" : "transparent",
                    }}
                  />
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Tabs */}
        <View className="bg-white rounded-md mt-4 overflow-hidden">
          <View accessibilityRole="tablist" className="flex-row flex-wrap border-b border-gray-100">
            {["details", "inspection", "history", "documents"].map((t) => (
              <TouchableOpacity
                key={t}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === t }}
                style={{ flexBasis: "50%" }}
                onPress={() => setActiveTab(t)}
                className={`grow px-3 min-h-[44px] justify-center items-center ${activeTab === t ? "border-b-2 border-market-primary" : ""}`}
              >
                <Text
                  className={`${activeTab === t ? "text-market-primary font-bold" : "text-gray-700"}`}
                >
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View className="p-3">
            {activeTab === "details" && (
              <View>
                <View className="flex-row flex-wrap -mx-2">
                  <View className="w-1/3 px-2">
                    <Text className="text-sm text-gray-500">Year</Text>
                    <Text className="font-bold">
                      {auction.vehicle?.year || "N/A"}
                    </Text>
                  </View>
                  <View className="w-1/3 px-2">
                    <Text className="text-sm text-gray-500">Fuel</Text>
                    <Text className="font-bold">
                      {auction.vehicle?.fuelType || "N/A"}
                    </Text>
                  </View>
                  <View className="w-1/3 px-2">
                    <Text className="text-sm text-gray-500">Trans</Text>
                    <Text className="font-bold">
                      {auction.vehicle?.transmission || "N/A"}
                    </Text>
                  </View>
                </View>

                {auction.vehicle?.description ? (
                  <View className="mt-3">
                    <Text className="font-extrabold">Description</Text>
                    <Text className="text-gray-700">
                      {auction.vehicle.description}
                    </Text>
                  </View>
                ) : null}

                {auction.vehicle?.features &&
                  Object.keys(auction.vehicle.features).length > 0 && (
                    <View className="mt-3">
                      <Text className="font-extrabold">Features</Text>
                      {Object.entries(auction.vehicle.features).map(
                        ([cat, list]: any) => (
                          <View key={cat} className="mt-2">
                            <Text className="font-semibold capitalize">
                              {cat}
                            </Text>
                            {Array.isArray(list) &&
                              list.map((f: any, i: number) => (
                                <Text key={i}>• {f}</Text>
                              ))}
                          </View>
                        ),
                      )}
                    </View>
                  )}
              </View>
            )}

            {activeTab === "inspection" && (
              <View>
                <Text className="mb-2">Inspection Report</Text>
                {auction.inspectionReport &&
                  Object.entries(auction.inspectionReport).map(
                    ([k, v]: [string, any]) => (
                      <View
                        key={k}
                        className="flex-row justify-between py-2 border-b border-gray-100"
                      >
                        <Text className="capitalize">{k}</Text>
                        <Text>{v}</Text>
                      </View>
                    ),
                  )}
                {(!auction.inspectionReport ||
                  Object.keys(auction.inspectionReport).length === 0) && (
                  <Text className="text-gray-500">
                    No inspection report available
                  </Text>
                )}
              </View>
            )}

            {(activeTab === "history" || activeTab === "documents") && (
              <View>
                {(activeTab === "history" ? history : documents).map(([label, value]) => (
                  <View key={label} className="flex-row flex-wrap justify-between gap-2 py-2 border-b border-market-line">
                    <Text className="text-market-muted">{label}</Text>
                    <Text className="font-semibold text-market-ink capitalize">{value ?? "Not provided"}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Bid History */}
        <View className="bg-white rounded-md mt-4 p-3">
          <Text className="font-extrabold">Bid History ({bids.length})</Text>
          {bids.length ? bids.map((item) => (
              <View key={item.id || [item.auctionId, item.amount, item.createdAt].join("-")}
                className="flex-row gap-2 justify-between py-3 border-b border-gray-100">
                <View className="flex-1">
                  <Text className="font-semibold">
                    {item.bidder?.firstName || "Unknown"}{" "}
                    {item.bidder?.lastName || ""}
                  </Text>
                  <Text className="text-gray-500 text-xs">
                    {new Date(item.createdAt).toLocaleString()}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="font-extrabold text-market-primary">
                    {formatPrice(item.amount)}
                  </Text>
                  {item.isWinning && (
                    <Text className="text-xs text-gray-500">Winning</Text>
                  )}
                </View>
              </View>
            )) : (
              <Text className="text-gray-500 text-center py-4">No bids yet</Text>
            )}
        </View>

        {/* Timer / Stats / Place Bid */}
        <View className="bg-white rounded-md mt-4 p-4 items-center">
          <Text className="text-xl font-extrabold">
            {auction.status === "live"
              ? formatTime(timeLeft)
              : auction.status?.toUpperCase()}
          </Text>
          <Text className="text-gray-500 mt-1">
            {auction.status === "live" ? "Time Remaining" : "Auction Status"}
          </Text>
        </View>

        <View className="bg-white rounded-md mt-4 p-4 items-center">
          <Text className="font-extrabold text-center">
            {auction.currentBid ? "Current highest bid" : "Starting price"}
          </Text>
          <Text className="text-2xl font-extrabold text-market-primary mt-2">
            {formatPrice(currentPrice)}
          </Text>

          <View
            style={{ width: "100%" }}
            className="bg-gray-200 h-2 rounded-full overflow-hidden mt-3"
          >
            <View
              style={{ width: `${progressPercentage}%`, height: 8 }}
              className="bg-market-primary rounded-full"
            />
          </View>

          <Text className="text-gray-500 mt-2">
            Starting: {formatPrice(auction.startingPrice)}
          </Text>
          {auction.reservePrice ? (
            <Text className="text-gray-500">
              Reserve: {formatPrice(auction.reservePrice)}
            </Text>
          ) : null}
          {auction.buyNowPrice ? (
            <Text className="text-green-600 font-semibold mt-1">
              Buy Now: {formatPrice(auction.buyNowPrice)}
            </Text>
          ) : null}
        </View>

        {auction.status === "live" && (
          <View className="bg-white rounded-md mt-4 p-4">
            <Text className="font-extrabold">Place Your Bid</Text>
            <TextInput
              keyboardType="numeric"
              placeholder={"Minimum: " + formatPrice(minimum)}
              value={bidAmount}
              onChangeText={setBidAmount}
              className="border border-gray-200 rounded p-3 mt-3"
            />
            <TouchableOpacity
              className={canBid ? "mt-3 rounded-full p-3 bg-market-primary" : "mt-3 rounded-full p-3 bg-market-muted"}
              onPress={handlePlaceBid}
              disabled={!canBid}
            >
              <Text className="text-white font-bold text-center">
                {isPlacingBid ? "Placing Bid..." : "Place Bid"}
              </Text>
            </TouchableOpacity>
            {auction.buyNowPrice && (
              <TouchableOpacity
                className="mt-2 rounded p-3 bg-green-600"
                onPress={async () => {
                  const result = await Alert.alert(
                    "Buy Now",
                    `Purchase this vehicle for ₹${auction.buyNowPrice?.toLocaleString()}?`,
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Confirm",
                        onPress: async () => {
                          const response = await auctionService.buyNow(
                            auction.id,
                          );
                          if (response.success) {
                            Alert.alert(
                              "Success",
                              "Purchase successful! You have won this auction.",
                            );
                            fetchAuctionDetails(auction.id);
                          } else {
                            Alert.alert(
                              "Error",
                              response.error || "Failed to process purchase",
                            );
                          }
                        },
                      },
                    ],
                  );
                }}
              >
                <Text className="text-white font-bold text-center">
                  Buy Now: {formatPrice(auction.buyNowPrice)}
                </Text>
              </TouchableOpacity>
            )}
            <Text className="text-xs text-gray-500 text-center mt-2">
              Minimum increment: {formatPrice(increment)}
            </Text>
          </View>
        )}

        <View className="bg-white rounded-md mt-4 p-4">
          <Text className="font-extrabold">Seller Information</Text>
          <Text className="mt-2 text-gray-700">{sellerName || "Seller details unavailable"}</Text>
          {typeof sellerRating === "number" && Number.isFinite(sellerRating) ? (
            <Text className="mt-1 text-gray-600">Rating {sellerRating.toFixed(1)} out of 5</Text>
          ) : null}
          {vehicleId ? (
            <TouchableOpacity
              accessibilityRole="link"
              className="mt-3 min-h-[44px] justify-center border border-gray-200 rounded p-3 items-center"
              onPress={() => router.push({ pathname: "/components/VechicleDetails", params: { id: vehicleId } })}
            >
              <Text className="font-bold">View vehicle listing</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View className="bg-white rounded-md mt-4 p-4">
          <Text className="font-extrabold">Auction Statistics</Text>
          <View className="mt-3">
            <View className="flex-row justify-between py-2 border-b border-gray-100">
              <Text>Total Bids:</Text>
              <Text>{auction.totalBids}</Text>
            </View>
            <View className="flex-row justify-between py-2 border-b border-gray-100">
              <Text>Started:</Text>
              <Text>{new Date(auction.startTime).toLocaleString()}</Text>
            </View>
            <View className="flex-row justify-between py-2 border-b border-gray-100">
              <Text>Ends:</Text>
              <Text>{new Date(auction.endTime).toLocaleString()}</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default AuctionRoom;
