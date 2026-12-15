import {RcTransferProgress} from "@/components/vehicle/RcTransfer";
import {InspectionQueue} from "@/components/tools/InspectionQueue";
import React, { useCallback, useEffect, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { bookingService } from "@/services/booking.service";
import { testDriveService } from "@/services/testdrive.service";
import { purchaseRequestService } from "@/services/purchase-request.service";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListingPhoto } from "@/components/ui/ListingPhoto";
import { useToast } from "@/components/ui/ToastBanner";
import {
  AnimatedSegmentedControl,
  FadeInSlide,
  ScalePressable,
  ShimmerBlock,
} from "@/components/motion/MotionPrimitives";
import type { Booking, PurchaseRequest, TestDrive } from "@/types";
import {
  formatINR,
  formatShortDate,
} from "@/utils/formatters";
import { Shadows } from "@/constants/theme";

type HubTab = "bookings" | "testdrives" | "offers";

const statusTone = (status: string) => {
  const s = status.toLowerCase();
  if (s === "active" || s === "confirmed" || s === "approved" || s === "completed") {
    return "success" as const;
  }
  if (s === "pending" || s === "payment_pending" || s === "expired") {
    return "warning" as const;
  }
  if (s === "cancelled" || s === "rejected") {
    return "danger" as const;
  }
  return "info" as const;
};

export default function BookingsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ incoming?: string; tab?: string }>();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [showIncoming, setShowIncoming] = useState(false);
  const incoming = showIncoming && user?.userType === "dealer";
  const [failed, setFailed] = useState<HubTab[]>([]);
  const [tab, setTab] = useState<HubTab>("bookings");
  useEffect(() => {
    if (params.incoming !== undefined) setShowIncoming(params.incoming === "1");
    if (params.tab === "bookings" || params.tab === "testdrives" || params.tab === "offers") setTab(params.tab);
  }, [params.incoming, params.tab]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [testDrives, setTestDrives] = useState<TestDrive[]>([]);
  const [offers, setOffers] = useState<PurchaseRequest[]>([]);
  const [walletRupees, setWalletRupees] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [salePrice, setSalePrice] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    run: (amount: number, reason: string) => Promise<void>;
    asksSalePrice?: boolean;
    asksCancelReason?: boolean;
  } | null>(null);

  const loadAll = useCallback(async () => {
    if (!isAuthenticated) {
      setBookings([]);
      setTestDrives([]);
      setOffers([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const [bookRes, tdRes, offerRes, walletRes] = await Promise.all([
        incoming ? bookingService.getDealerBookings() : bookingService.getMyBookings(),
        incoming ? testDriveService.getDealerTestDrives() : testDriveService.getMyTestDrives(),
        incoming ? purchaseRequestService.getDealerRequests() : purchaseRequestService.getBuyerRequests(),
        incoming ? null : bookingService.getWalletBalance(),
      ]);

      setBookings(bookRes.success ? bookRes.data || [] : []);
      setTestDrives(tdRes.success ? tdRes.data || [] : []);
      setOffers(offerRes.success ? offerRes.data || [] : []);
      setWalletRupees(walletRes?.success ? walletRes.data?.availableRupees ?? null : null);
      const failures: HubTab[] = [];
      if (!bookRes.success) failures.push("bookings");
      if (!tdRes.success) failures.push("testdrives");
      if (!offerRes.success) failures.push("offers");
      setFailed(failures);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAuthenticated, incoming]);

  useFocusEffect(useCallback(() => {
    if (isAuthenticated) setLoading(true);
    void loadAll();
  }, [isAuthenticated, loadAll]));

  const confirmMutation = (
    title: string,
    description: string,
    confirmLabel: string,
    mutate: (amount: number) => Promise<{ success: boolean; error?: string }>,
    asksSalePrice = false,
  ) => setConfirmAction({
    title, description, confirmLabel, asksSalePrice,
    run: async (amount) => {
      const result = await mutate(amount);
      if (result.success) {
        showToast("Activity updated", undefined, "success");
        await loadAll();
      } else {
        showToast("Could not update activity", result.error, "error");
      }
    },
  });

  if (authLoading) {
    return (
      <SafeAreaView className="flex-1 bg-market-canvas p-4" edges={["left", "right"]}>
        <ShimmerBlock height={110} borderRadius={24} />
        <ShimmerBlock height={180} borderRadius={24} style={{ marginTop: 16 }} />
      </SafeAreaView>
    );
  }

  if (!isAuthenticated) {
    return (
      <AuthPromptCard
        eyebrow="GARAGE & BOOKINGS"
        title="Track bookings, test drives & offers"
        subtitle="Sign in to view active reservations, scheduled test drives, and purchase offers."
      />
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-market-canvas" edges={["left", "right"]}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40, width: "100%", maxWidth: 880, alignSelf: "center" }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadAll();
            }}
          />
        }
      >
        <FadeInSlide index={0} className="mb-4">
          <Text accessibilityRole="header" className="text-3xl font-black text-slate-900">
            {incoming ? "Dealer activity" : "Bookings & schedule"}
          </Text>
          {user?.userType === "dealer" ? (
            <View className="self-start mt-3">
              <Button title={incoming ? "My activity" : "Incoming requests"} size="sm" variant="secondary" onPress={() => {
                setLoading(true);
                setShowIncoming(!incoming);
              }} />
            </View>
          ) : null}
        </FadeInSlide>

        {/* Metrics Strip */}
        <FadeInSlide index={1} className="flex-row gap-2.5 mb-5">
          {[
            { label: "BOOKINGS", value: String(bookings.length) },
            { label: "TEST DRIVES", value: String(testDrives.length) },
            { label: "OFFERS", value: String(offers.length) },
            ...(!incoming ? [{ label: "WALLET", value: walletRupees === null ? "—" : formatINR(walletRupees) }] : []),
          ].map((m) => (
            <View
              key={m.label}
              className="flex-1 bg-white rounded-2xl p-3 items-center border border-slate-100"
              style={Shadows.sm}
            >
              <Text className="text-base font-black text-slate-900" numberOfLines={1}>
                {m.value}
              </Text>
              <Text className="text-[9px] font-extrabold text-slate-400 tracking-wider mt-0.5">
                {m.label}
              </Text>
            </View>
          ))}
        </FadeInSlide>

        <View className="mb-4">
          <AnimatedSegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: "bookings", label: "Bookings", badge: bookings.length },
              { value: "testdrives", label: "Test Drives", badge: testDrives.length },
              { value: "offers", label: "Offers", badge: offers.length },
            ]}
          />
        </View>

        {incoming&&tab==="bookings"&& !loading&& <InspectionQueue admin={false}/>}
        {loading ? (
          <View className="gap-3">
            <ShimmerBlock height={150} borderRadius={24} />
            <ShimmerBlock height={150} borderRadius={24} />
          </View>
        ) : null}

        {!loading && failed.includes(tab) ? (
          <EmptyState icon="cloud-offline-outline" title="Activity could not be loaded" actionLabel="Retry" onAction={() => {
            setLoading(true);
            void loadAll();
          }} />
        ) : null}

        {!loading && !failed.includes(tab) && tab === "bookings" ? (
          bookings.length === 0 ? (
            <EmptyState
              icon="calendar-outline"
              title="No bookings yet"
              description="Book any curated vehicle to reserve it or track delivery here."
              actionLabel="Browse Cars"
              onAction={() => router.push("/(drawer)/(tabs)/Cars")}
            />
          ) : (
            bookings.map((b, idx) => {
              const title =
                b.vehicle?.title ||
                `${b.vehicle?.year || ""} ${b.vehicle?.brand || ""} ${b.vehicle?.model || ""}`.trim() ||
                "Vehicle Booking";
              const photo = b.vehicle?.images?.find((image) => image.trim());
              return (
                <FadeInSlide key={b.id} index={idx} className="mb-3">
                  <View
                    className="bg-white rounded-3xl overflow-hidden border border-slate-100"
                    style={Shadows.md}
                  >
                    <ScalePressable
                      onPress={() => {
                        if (b.vehicleId) {
                          router.push({
                            pathname: "/components/VechicleDetails",
                            params: { id: b.vehicleId },
                          });
                        }
                      }}
                      className="flex-row p-3.5 gap-3.5"
                    >
                      <ListingPhoto uri={photo} label={title} style={{ width: 96, height: 96, borderRadius: 16 }} />
                      <View className="flex-1 justify-between">
                        <View className="flex-row items-start justify-between gap-2">
                          <Text className="text-sm font-extrabold text-slate-900 flex-1" numberOfLines={2}>
                            {title}
                          </Text>
                          <Badge label={b.status} tone={statusTone(b.status)} />
                        </View>
                        <View className="flex-row items-center justify-between mt-2">
                          <View>
                            <Text className="text-[10px] text-slate-400 font-bold uppercase">
                              {b.bookingType === "book" ? "Deposit" : "Asking price"}
                            </Text>
                            <Text className="text-sm font-black text-slate-900">
                              {formatINR(b.bookingType === "book" ? b.depositAmount ?? b.feeAmount : b.vehicle?.price)}
                            </Text>
                          </View>
                          <View className="items-end">
                            <Text className="text-[10px] text-slate-400 font-bold uppercase">
                              Created
                            </Text>
                            <Text className="text-xs font-bold text-slate-600">
                              {formatShortDate(b.createdAt)}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </ScalePressable>

                    {incoming && b.status === "active" ? (
                      <View className="px-3.5 pb-3.5">
                        <Button title="Record sale" size="sm" onPress={() => {
                          setSalePrice(b.vehicle?.price ? String(b.vehicle.price) : "");
                          confirmMutation(
                            "Record sale?",
                            `Mark ${title} sold to the buyer on this booking.`,
                            "Record sale",
                            (amount) => bookingService.convertBooking(b.id, amount),
                            true,
                          );
                        }} />
                      </View>
                    ) : null}
                    {!incoming && b.status === "active" ? (
                      <View className="flex-row gap-2 px-3.5 pb-3.5">
                        <View className="flex-1">
                          <Button
                            title="Cancel Booking"
                            variant="secondary"
                            size="sm"
                            onPress={() =>
                              setConfirmAction({
                                title: "Cancel Booking?",
                                description: `Cancel your reservation for ${title}?`,
                                confirmLabel: "Cancel Booking",
                                run: async () => {
                                  const res = await bookingService.cancelBooking(b.id);
                                  if (res.success) {
                                    showToast("Booking cancelled", undefined, "info");
                                    await loadAll();
                                  } else {
                                    showToast("Failed", res.error || "Could not cancel", "error");
                                  }
                                },
                              })
                            }
                          />
                        </View>
                        {b.isRefundable && b.walletState === "held" ? (
                          <View className="flex-1">
                            <Button
                              title="Refund"
                              variant="primary"
                              size="sm"
                              onPress={() =>
                                setConfirmAction({
                                  title: "Request Refund?",
                                  description: `Initiate refund for ${title}?`,
                                  confirmLabel: "Request Refund",
                                  run: async () => {
                                    const res = await bookingService.refundBooking(b.id);
                                    if (res.success) {
                                      showToast("Refund initiated", undefined, "success");
                                      await loadAll();
                                    } else {
                                      showToast("Failed", res.error || "Refund failed", "error");
                                    }
                                  },
                                })
                              }
                            />
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </FadeInSlide>
              );
            })
          )
        ) : null}

        {!loading && !failed.includes(tab) && tab === "testdrives" ? (
          testDrives.length === 0 ? (
            <EmptyState
              icon="car-outline"
              title="No test drives scheduled"
              description="Open any vehicle page and tap Test Drive to pick a convenient slot."
              actionLabel="Explore Vehicles"
              onAction={() => router.push("/(drawer)/(tabs)/Cars")}
            />
          ) : (
            testDrives.map((td, idx) => (
              <FadeInSlide key={td.id} index={idx} className="mb-3">
                <View
                  className="bg-white rounded-3xl p-4 border border-slate-100"
                  style={Shadows.md}
                >
                  <View className="flex-row items-start justify-between gap-2">
                    <View className="flex-1">
                      <Text className="text-base font-extrabold text-slate-900">
                        {td.vehicleTitle || td.vehicle?.title || "Vehicle Test Drive"}
                      </Text>
                      {td.dealerName || td.dealer?.dealershipName ? (
                        <Text className="text-xs text-slate-500 mt-0.5">
                          {td.dealerName || td.dealer?.dealershipName}
                        </Text>
                      ) : null}
                    </View>
                    <Badge label={td.status} tone={statusTone(td.status)} />
                  </View>

                  <View className="flex-row items-center gap-4 mt-3 bg-slate-50 rounded-2xl p-3">
                    <View className="flex-row items-center gap-1.5">
                      <Ionicons name="calendar-outline" size={14} color="#2463EB" />
                      <Text className="text-xs font-bold text-slate-800">
                        {formatShortDate(td.scheduledDate)}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-1.5">
                      <Ionicons name="time-outline" size={14} color="#2463EB" />
                      <Text className="text-xs font-bold text-slate-800">
                        {td.scheduledTime}
                      </Text>
                    </View>
                  </View>

                  {td.dealerNotes ? (
                    <Text className="text-xs text-slate-500 mt-2.5">
                      Dealer note: {td.dealerNotes}
                    </Text>
                  ) : null}

                  {incoming && (td.status === "pending" || td.status === "confirmed") ? (
                    <View className="flex-row flex-wrap gap-2 mt-3">
                      {td.status === "pending" ? (
                        <>
                          <Button size="sm" title="Confirm test drive" onPress={() => confirmMutation(
                            "Confirm test drive?", "Accept the requested time slot.", "Confirm", () => testDriveService.updateStatus(td.id, "confirmed")
                          )} />
                          <Button size="sm" title="Decline" variant="secondary" onPress={() => confirmMutation(
                            "Decline test drive?", "Release this time slot.", "Decline", () => testDriveService.updateStatus(td.id, "rejected")
                          )} />
                        </>
                      ) : (
                        <Button size="sm" title="Mark completed" onPress={() => confirmMutation(
                          "Complete test drive?", "Record that the test drive took place.", "Complete", () => testDriveService.updateStatus(td.id, "completed")
                        )} />
                      )}
                    </View>
                  ) : null}
                  {!incoming && (td.status === "pending" || td.status === "confirmed") ? (
                    <View className="mt-3">
                      <Button
                        title="Cancel Test Drive"
                        variant="secondary"
                        size="sm"
                        onPress={() =>
                          setConfirmAction({
                            title: "Cancel Test Drive?",
                            description: "This will release your reserved time slot.",
                            confirmLabel: "Cancel Slot",
                            run: async () => {
                              const res = await testDriveService.updateStatus(td.id, "cancelled");
                              if (res.success) {
                                showToast("Test drive cancelled", undefined, "info");
                                await loadAll();
                              } else {
                                showToast("Failed", res.error || "Could not cancel", "error");
                              }
                            },
                          })
                        }
                      />
                    </View>
                  ) : null}
                </View>
              </FadeInSlide>
            ))
          )
        ) : null}

        {!loading && !failed.includes(tab) && tab === "offers" ? (
          offers.length === 0 ? (
            <EmptyState
              icon="pricetag-outline"
              title="No purchase offers yet"
              description="Use Make Offer on any vehicle to negotiate directly with the dealer."
              actionLabel="Explore Vehicles"
              onAction={() => router.push("/(drawer)/(tabs)/Cars")}
            />
          ) : (
            offers.map((off, idx) => (
              <FadeInSlide key={off.id} index={idx} className="mb-3">
                <View
                  className="bg-white rounded-3xl p-4 border border-slate-100"
                  style={Shadows.md}
                >
                  <View className="flex-row items-start justify-between gap-2">
                    <Text className="text-base font-extrabold text-slate-900 flex-1">
                      {off.vehicle?.title || "Purchase Offer"}
                    </Text>
                    <Badge label={off.status} tone={statusTone(off.status)} />
                  </View>

                  <View className="flex-row justify-between mt-3 bg-slate-50 rounded-2xl p-3">
                    <View>
                      <Text className="text-[10px] font-bold text-slate-400 uppercase">
                        {incoming ? "Buyer offer" : "Your offer"}
                      </Text>
                      <Text className="text-base font-black text-market-primary-strong mt-0.5">
                        {formatINR(off.offeredPrice)}
                      </Text>
                    </View>
                    <View className="items-end">
                      <Text className="text-[10px] font-bold text-slate-400 uppercase">
                        Asking Price
                      </Text>
                      <Text className="text-sm font-bold text-slate-700 mt-0.5">
                        {formatINR(off.vehicle?.price)}
                      </Text>
                    </View>
                  </View>

                  <RcTransferProgress request={off} incoming={incoming} refresh={loadAll} />
                  {off.dealerNotes || off.rejectionReason ? (
                    <Text className="text-xs text-slate-600 mt-2.5">
                      Dealer response: {off.dealerNotes || off.rejectionReason}
                    </Text>
                  ) : null}

                  {incoming && off.status === "pending" ? (
                    <View className="flex-row flex-wrap gap-2 mt-3">
                      <Button size="sm" title="Approve offer" onPress={() => confirmMutation(
                        "Approve offer?", `Accept the buyer's offer of ${formatINR(off.offeredPrice)}.`, "Approve", () => purchaseRequestService.approveRequest(off.id)
                      )} />
                      <Button size="sm" title="Reject offer" variant="secondary" onPress={() => confirmMutation(
                        "Reject offer?", "Decline this purchase offer.", "Reject", () => purchaseRequestService.rejectRequest(off.id)
                      )} />
                    </View>
                  ) : null}
                  {incoming && (off.status === "approved" || off.status === "payment_pending") ? (
                    <Button size="sm" title="Cancel approval" variant="secondary" onPress={() => {
                      setCancelReason("");
                      setConfirmAction({
                        title: "Cancel this approval?",
                        description: "The buyer will be notified. Any deposit tied to this approval will be refunded.",
                        confirmLabel: "Cancel approval",
                        asksCancelReason: true,
                        run: async (_amount, reason) => {
                          const result = await purchaseRequestService.cancelRequest(off.id, reason);
                          if (!result.success) showToast("Could not cancel approval", result.error, "error");
                          else showToast("Approval cancelled", undefined, "success");
                          await loadAll();
                        },
                      });
                    }} />
                  ) : null}
                  {!incoming && (off.status === "pending" || off.status === "approved" || off.status === "payment_pending") ? (
                    <View className="mt-3">
                      <Button
                        title="Withdraw Offer"
                        variant="secondary"
                        size="sm"
                        onPress={() =>
                          setConfirmAction({
                            title: "Withdraw Offer?",
                            description: "Cancel your purchase offer for this vehicle?",
                            confirmLabel: "Withdraw",
                            run: async () => {
                              const res = await purchaseRequestService.cancelRequest(
                                off.id,
                                "Cancelled by buyer"
                              );
                              if (res.success) {
                                showToast("Offer withdrawn", undefined, "info");
                                await loadAll();
                              } else {
                                showToast("Failed", res.error || "Could not cancel", "error");
                              }
                            },
                          })
                        }
                      />
                    </View>
                  ) : null}
                </View>
              </FadeInSlide>
            ))
          )
        ) : null}
      </ScrollView>

      {confirmAction ? (
        <ConfirmDialog
          visible
          destructive
          title={confirmAction.title}
          description={confirmAction.description}
          confirmLabel={confirmAction.confirmLabel}
          loading={actionLoading}
          confirmDisabled={(confirmAction.asksSalePrice && !(Number(salePrice) > 0 && Number.isFinite(Number(salePrice)))) || (confirmAction.asksCancelReason && cancelReason.trim().length < 5)}
          onCancel={() => setConfirmAction(null)}
          onConfirm={() => {
            void (async () => {
              try {
                setActionLoading(true);
                await confirmAction.run(Number(salePrice), cancelReason.trim());
              } finally {
                setActionLoading(false);
                setConfirmAction(null);
              }
            })();
          }}
        >
          {confirmAction.asksCancelReason ? (
            <TextInput accessibilityLabel="Reason for cancelling approval" placeholder="Tell the buyer why" multiline maxLength={500} value={cancelReason} onChangeText={setCancelReason} className="mt-4 rounded-xl border border-slate-200 p-3 text-slate-950" />
          ) : null}
          {confirmAction.asksSalePrice ? (
            <TextInput accessibilityLabel="Agreed sale price" placeholder="Agreed sale price (₹)" keyboardType="number-pad" value={salePrice} onChangeText={setSalePrice} className="mt-4 rounded-xl border border-slate-200 p-3 text-slate-950" />
          ) : null}
        </ConfirmDialog>
      ) : null}
    </SafeAreaView>
  );
}
