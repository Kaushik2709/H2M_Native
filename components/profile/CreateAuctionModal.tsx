import { useState } from "react";
import { Modal, ScrollView, Text, TextInput, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { AnimatedSegmentedControl } from "@/components/motion/MotionPrimitives";
import { auctionService } from "@/services/auction.service";
import type { Vehicle } from "@/types";

export function CreateAuctionModal({ vehicle, onClose, onCreated }: {
  vehicle: Vehicle;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [startingPrice, setStartingPrice] = useState(String(vehicle.price));
  const [bidIncrement, setBidIncrement] = useState("1000");
  const [duration, setDuration] = useState<"1" | "6" | "24">("6");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const start = async () => {
    if (busy) return;
    const startPrice = Number(startingPrice);
    const increment = Number(bidIncrement);
    if (!Number.isSafeInteger(startPrice) || !Number.isSafeInteger(increment) || startPrice <= 0 || increment <= 0) {
      setError("Starting price and bid increment must be positive whole rupee amounts.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const now = Date.now();
      const result = await auctionService.createAuction({
        vehicleId: vehicle.id,
        startingPrice: startPrice,
        bidIncrement: increment,
        startTime: new Date(now).toISOString(),
        endTime: new Date(now + Number(duration) * 3_600_000).toISOString(),
        auctionType: "open",
      });
      if (result.success && result.data?.id) onCreated(result.data.id);
      else setError(result.error || "The auction could not be started.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!busy) onClose(); }}>
      <View className="flex-1 bg-slate-950/60 justify-center items-center px-4">
        <ScrollView className="grow-0 w-full max-w-md bg-white rounded-3xl" contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" className="text-xl font-black text-slate-950">Start auction</Text>
          <Text className="text-sm text-slate-600">{vehicle.title}</Text>
          <Text className="text-sm font-bold text-slate-800">Starting price (₹)</Text>
          <TextInput accessibilityLabel="Starting price" value={startingPrice} onChangeText={setStartingPrice} keyboardType="number-pad" editable={!busy} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-slate-950" />
          <Text className="text-sm font-bold text-slate-800">Minimum bid increment (₹)</Text>
          <TextInput accessibilityLabel="Minimum bid increment" value={bidIncrement} onChangeText={setBidIncrement} keyboardType="number-pad" editable={!busy} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-slate-950" />
          <Text className="text-sm font-bold text-slate-800">Duration</Text>
          <AnimatedSegmentedControl value={duration} onChange={setDuration} options={[{ value: "1", label: "1 hour" }, { value: "6", label: "6 hours" }, { value: "24", label: "24 hours" }]} />
          <Text className="text-sm text-slate-600">This changes the listing from direct sale to an auction and opens bidding immediately.</Text>
          {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
          <Button title="Start bidding now" loading={busy} onPress={() => void start()} />
          <Button title="Cancel" variant="ghost" disabled={busy} onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}
