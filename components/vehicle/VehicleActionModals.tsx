import {useRcTransfer} from "./RcTransfer";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastBanner";
import { testDriveService } from "@/services/testdrive.service";
import { purchaseRequestService } from "@/services/purchase-request.service";
import { reviewService } from "@/services/review.service";
import type { Vehicle } from "@/types";
import { formatINR } from "@/utils/formatters";

const getUpcomingDates = () => {
  const dates: { iso: string; label: string }[] = [];
  for (let i = 1; i <= 7; i++) {
    const d = new Date(Date.now() + i * 86400000);
    const iso = new Intl.DateTimeFormat("en-CA", {
      year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata",
    }).format(d);
    const label = d.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      timeZone: "Asia/Kolkata",
    });
    dates.push({ iso, label });
  }
  return dates;
};

/* ─── Test Drive Modal ──────────────────────────────────────────────────── */
export const TestDriveModal: React.FC<{
  visible: boolean;
  vehicle: Vehicle;
  onClose: () => void;
  onBooked?: () => void;
}> = ({ visible, vehicle, onClose, onBooked }) => {
  const { showToast } = useToast();
  const dates = getUpcomingDates();
  const [selectedDate, setSelectedDate] = useState(dates[0].iso);
  const [slots, setSlots] = useState<string[]>([]);
  const [selectedTime, setSelectedTime] = useState("");
  const [slotError, setSlotError] = useState("");
  const [slotRetry, setSlotRetry] = useState(0);
  const [notes, setNotes] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const dealerId = vehicle.dealer?.id || vehicle.dealerId;
    setSelectedTime("");
    setSlots([]);
    setSlotError("");
    if (!dealerId) {
      setSlotError("Online scheduling is unavailable for this seller.");
      setLoadingSlots(false);
      return;
    }
    let mounted = true;
    void (async () => {
      setLoadingSlots(true);
      const res = await testDriveService.getAvailableSlots(dealerId, selectedDate);
      if (mounted && res.success && Array.isArray(res.data)) {
        setSlots(res.data);
      } else if (mounted) {
        setSlotError(res.error || "Available times could not be loaded.");
      }
      if (mounted) setLoadingSlots(false);
    })();
    return () => {
      mounted = false;
    };
  }, [visible, selectedDate, vehicle.dealer?.id, vehicle.dealerId, slotRetry]);

  const handleSubmit = async () => {
    if (submitting || loadingSlots || !slots.includes(selectedTime)) return;
    try {
      setSubmitting(true);
      const res = await testDriveService.bookTestDrive({
        vehicleId: vehicle.id,
        scheduledDate: selectedDate,
        scheduledTime: selectedTime,
        userNotes: notes.trim() || undefined,
      });
      if (res.success) {
        showToast(
          "Test drive requested",
          `${selectedDate} at ${selectedTime}`,
          "success"
        );
        onBooked?.();
        onClose();
      } else {
        showToast("Unable to schedule", res.error || "Please try another slot.", "error");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 bg-slate-950/60 justify-end">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="bg-white rounded-t-3xl p-5 max-h-[85%] w-full max-w-[680px] self-center"
        >
          <View className="flex-row items-center justify-between mb-4">
            <View>
              <Text accessibilityRole="header" className="text-xl font-extrabold text-market-ink">Schedule a test drive</Text>
              <Text className="text-xs text-slate-500 mt-0.5" numberOfLines={1}>
                {vehicle.title}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close test-drive scheduler" hitSlop={8} onPress={onClose}>
              <Ionicons name="close" size={22} color="#64748B" />
            </Pressable>
          </View>

          <Text className="text-[11px] font-bold text-slate-400 tracking-wider uppercase mb-2">
            Choose Date
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4" contentContainerStyle={{ gap: 8 }}>
            {dates.map((d) => {
              const active = d.iso === selectedDate;
              return (
                <Pressable
                  key={d.iso}
                  accessibilityRole="button"
                  accessibilityLabel={d.label}
                  accessibilityState={{ selected: active }}
                  onPress={() => setSelectedDate(d.iso)}
                  className={`px-4 py-2.5 rounded-2xl border ${
                    active ? "bg-slate-900 border-slate-900" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <Text className={`text-xs font-bold ${active ? "text-white" : "text-slate-700"}`}>
                    {d.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text className="text-[11px] font-bold text-slate-400 tracking-wider uppercase mb-2">
            Available times (IST)
          </Text>
          {loadingSlots ? (
            <ActivityIndicator size="small" color="#0F1729" style={{ marginVertical: 12 }} />
          ) : slotError ? (
            <View className="mb-4">
              <Text accessibilityRole="alert" className="text-sm text-red-800">{slotError}</Text>
              {vehicle.dealer?.id || vehicle.dealerId ? <Button title="Retry times" variant="ghost" size="sm" onPress={() => setSlotRetry((value) => value + 1)} /> : null}
            </View>
          ) : slots.length === 0 ? (
            <Text className="text-sm text-slate-600 mb-4">No times available on this date. Choose another day.</Text>
          ) : (
            <View className="flex-row flex-wrap gap-2 mb-4">
              {slots.map((slot) => {
                const active = slot === selectedTime;
                return (
                  <Pressable
                    key={slot}
                    accessibilityRole="button"
                    accessibilityLabel={slot}
                    accessibilityState={{ selected: active }}
                    onPress={() => setSelectedTime(slot)}
                    className={`px-4 py-2 rounded-xl border ${
                      active ? "bg-market-ink border-market-ink" : "bg-slate-50 border-market-line"
                    }`}
                  >
                    <Text className={`text-xs font-bold ${active ? "text-white" : "text-slate-700"}`}>
                      {slot}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          <Text className="text-[11px] font-bold text-slate-400 tracking-wider uppercase mb-2">
            Notes for Dealer (Optional)
          </Text>
          <TextInput
            placeholder="Preferred pickup or questions…"
            placeholderTextColor="#94A3B8"
            value={notes}
            onChangeText={setNotes}
            className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-900 mb-5"
          />

          <Button
            title="Confirm Test Drive"
            leftIcon="calendar-outline"
            loading={submitting}
            disabled={loadingSlots || !selectedTime}
            onPress={handleSubmit}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
};

/* ─── Make Purchase Offer Modal ─────────────────────────────────────────── */
export const MakeOfferModal: React.FC<{
  visible: boolean;
  vehicle: Vehicle;
  onClose: () => void;
  onSuccess?: () => void;
}> = ({ visible, vehicle, onClose, onSuccess }) => {
  const { showToast } = useToast();
  const rc = useRcTransfer();
  const [offerAmount, setOfferAmount] = useState(
    String(Math.round((vehicle.price || 0) * 0.95))
  );
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const parsed = Number(offerAmount.replace(/[^0-9]/g, ""));
    if (!parsed || parsed <= 0) {
      showToast("Invalid offer", "Enter a valid offer price.", "warning");
      return;
    }
    try {
      setSubmitting(true);
      const res = await rc.run(() => purchaseRequestService.createRequest({
        rcTransfer: rc.checked || undefined,
        vehicleId: vehicle.id,
        offeredPrice: parsed,
        message: message.trim() || undefined,
      }));
      if (res.success) {
        showToast("Offer sent", `Your offer of ${formatINR(parsed)} was sent.`, "success");
        onSuccess?.();
        onClose();
      } else {
        showToast("Could not send offer", res.error || "Please try again.", "error");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 bg-slate-950/60 justify-end">
        <Pressable onPress={(e) => e.stopPropagation()} className="bg-white rounded-t-3xl p-5">
          <View className="flex-row items-center justify-between mb-4">
            <View>
              <Text className="text-lg font-black text-slate-900">Make an Offer</Text>
              <Text className="text-xs text-slate-500 mt-0.5">
                Asking price: {formatINR(vehicle.price)}
              </Text>
            </View>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color="#64748B" />
            </Pressable>
          </View>

          <Text className="text-[11px] font-bold text-slate-400 tracking-wider uppercase mb-2">
            Your Offer (INR)
          </Text>
          <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-2xl px-4 h-13 mb-4">
            <Text className="text-base font-bold text-slate-900 mr-1.5">₹</Text>
            <TextInput
              keyboardType="number-pad"
              value={offerAmount}
              onChangeText={setOfferAmount}
              className="flex-1 text-base font-extrabold text-slate-900 py-3"
            />
          </View>

          <Text className="text-[11px] font-bold text-slate-400 tracking-wider uppercase mb-2">
            Message to Seller (Optional)
          </Text>
          <TextInput
            placeholder="Ready for immediate inspection and transfer…"
            placeholderTextColor="#94A3B8"
            multiline
            numberOfLines={3}
            value={message}
            onChangeText={setMessage}
            className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-900 mb-5"
          />

          {rc.optIn}
          {rc.terms}
          <Button
            title="Send Purchase Offer"
            leftIcon="pricetag-outline"
            loading={submitting}
            onPress={handleSubmit}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const ownerReviewFields = [
  ["performanceRating", "Performance (1–5)"], ["comfortRating", "Comfort (1–5)"],
  ["fuelEfficiencyRating", "Fuel efficiency (1–5)"], ["valueForMoneyRating", "Value (1–5)"],
  ["maintenanceRating", "Maintenance (1–5)"], ["ownershipMonths", "Months owned"],
  ["kmsDuringOwnership", "Kilometres driven"],
] as const;

/* ─── Write Review Modal ────────────────────────────────────────────────── */
export const WriteReviewModal: React.FC<{
  visible: boolean;
  vehicleId: string;
  transactionId?: string;
  onClose: () => void;
  onSubmitted: () => void;
}> = ({ visible, vehicleId, transactionId, onClose, onSubmitted }) => {
  const { showToast } = useToast();
  const [rating, setRating] = useState(5);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [pros, setPros] = useState("");
  const [cons, setCons] = useState("");
  const [title, setTitle] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [usageType, setUsageType] = useState<"mixed" | "city" | "highway">("mixed");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (reviewText.trim().length < 10) {
      showToast("Review too short", "Please write at least 10 characters.", "warning");
      return;
    }
    const scores = Object.fromEntries(Object.entries(details).filter(([, value]) => value.trim()).map(([key, value]) => [key, Number(value)]));
    if (Object.entries(scores).some(([key, value]) => !Number.isSafeInteger(value) || value < (key.endsWith("Rating") ? 1 : 0) || (key.endsWith("Rating") && value > 5))) {
      showToast("Check your review details", "Scores must be between 1 and 5.", "warning");
      return;
    }
    try {
      setSubmitting(true);
      const res = await reviewService.createReview({
        vehicleId,
        overallRating: rating,
        transactionId,
        title: title.trim() || undefined,
        reviewText: reviewText.trim(),
        usageType,
        ...scores,
        pros: pros.split("\n").map((line) => line.trim()).filter(Boolean),
        cons: cons.split("\n").map((line) => line.trim()).filter(Boolean),
      });
      if (res.success) {
        showToast("Review submitted", "Thank you for sharing your experience.", "success");
        setTitle("");
        setReviewText("");
        setUsageType("mixed");
        setDetails({});
        setPros("");
        setCons("");
        onSubmitted();
        onClose();
      } else {
        showToast("Failed", res.error || "Could not submit review.", "error");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 bg-slate-950/60 justify-end">
        <Pressable onPress={(e) => e.stopPropagation()} className="bg-white rounded-t-3xl p-5">
          <View className="flex-row items-center justify-between mb-4">
            <Text className="text-lg font-black text-slate-900">Write a Review</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color="#64748B" />
            </Pressable>
          </View>

          <Text className="text-[11px] font-bold text-slate-400 tracking-wider uppercase mb-2">
            Rating
          </Text>
          <View className="flex-row gap-2 mb-4">
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable key={star} onPress={() => setRating(star)} className="p-1">
                <Ionicons
                  name={star <= rating ? "star" : "star-outline"}
                  size={28}
                  color={star <= rating ? "#F59E0B" : "#CBD5E1"}
                />
              </Pressable>
            ))}
          </View>

          <TextInput
            placeholder="Headline (optional)"
            placeholderTextColor="#94A3B8"
            value={title}
            onChangeText={setTitle}
            className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-900 mb-3"
          />
          <TextInput
            placeholder="Share driving feel, condition, dealer transparency…"
            placeholderTextColor="#94A3B8"
            multiline
            numberOfLines={4}
            value={reviewText}
            onChangeText={setReviewText}
            className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-900 mb-5 min-h-[100px]"
            textAlignVertical="top"
          />

          <ScrollView style={{ maxHeight: 190 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
            <Text className="font-semibold">Usage type</Text>
            <View className="flex-row flex-wrap gap-2">
              {(["mixed", "city", "highway"] as const).map((use) => <Button key={use}
                title={use === "mixed" ? "Mixed" : use === "city" ? "City" : "Highway"} size="sm"
                variant={usageType === use ? "primary" : "secondary"} onPress={() => setUsageType(use)} />)}
            </View>
            {ownerReviewFields.map(([key, label]) => <TextInput key={key} accessibilityLabel={label} placeholder={label} keyboardType="number-pad" value={details[key] || ""} onChangeText={(value) => setDetails((current) => ({ ...current, [key]: value }))} className="rounded-xl border border-slate-200 p-3" />)}
            <TextInput accessibilityLabel="Pros" placeholder="Pros, one per line" multiline value={pros} onChangeText={setPros} className="rounded-xl border border-slate-200 p-3" />
            <TextInput accessibilityLabel="Cons" placeholder="Cons, one per line" multiline value={cons} onChangeText={setCons} className="rounded-xl border border-slate-200 p-3" />
          </ScrollView>
          <Button title="Submit Review" loading={submitting} onPress={handleSubmit} />
        </Pressable>
      </Pressable>
    </Modal>
  );
};
