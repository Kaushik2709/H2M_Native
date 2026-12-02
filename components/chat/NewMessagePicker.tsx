import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/ui/Button";
import { chatService } from "@/services/chat.service";
import { vehicleService } from "@/services/vehicle.service";
import type { Vehicle } from "@/types";

type Props = {
  userId?: string;
  onClose: () => void;
  onSelect: (threadId: string) => void;
};

export function NewMessagePicker({ userId, onClose, onSelect }: Props) {
  const [search, setSearch] = useState("");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [listError, setListError] = useState("");
  const [connectError, setConnectError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const result = await vehicleService.getVehicles({ search: search.trim() || undefined, limit: 24 });
      if (!active) return;
      if (result.success && result.data) {
        setVehicles(result.data.items.filter((vehicle) => !userId || vehicle.ownerId !== userId));
      } else {
        setListError(result.error || "Vehicle listings could not be loaded.");
      }
      setLoading(false);
    }, search.trim() ? 250 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [search, retry, userId]);

  const openConversation = async (vehicle: Vehicle) => {
    if (connectingId) return;
    setConnectingId(vehicle.id);
    setConnectError("");
    try {
      const result = await chatService.connectDealer(vehicle.id);
      if (result.success && result.data?.threadId) {
        onSelect(result.data.threadId);
      } else {
        setConnectError(result.error || "The conversation could not be opened.");
      }
    } finally {
      setConnectingId(null);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!connectingId) onClose(); }}>
      <View className="flex-1 justify-center items-center px-4 bg-slate-950/50">
        <View className="w-full max-w-lg h-[78%] max-h-[620px] rounded-3xl bg-white p-5">
          <View className="flex-row items-start justify-between gap-3 mb-4">
            <View className="flex-1">
              <Text accessibilityRole="header" className="text-xl font-black text-slate-950">New message</Text>
              <Text className="text-sm text-slate-600 mt-1">Choose a listing to message its seller.</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close new message" hitSlop={8} disabled={!!connectingId} onPress={onClose} className="p-2 rounded-full bg-slate-100">
              <Ionicons name="close" size={20} color="#334155" />
            </Pressable>
          </View>

          <TextInput
            accessibilityLabel="Search vehicle listings"
            placeholder="Search cars or bikes"
            placeholderTextColor="#64748B"
            value={search}
            editable={!connectingId}
            onChangeText={(value) => {
              setLoading(true);
              setListError("");
              setConnectError("");
              setSearch(value);
            }}
            className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-950"
          />
          {connectError ? <Text accessibilityRole="alert" className="text-sm text-red-800 mt-3">{connectError}</Text> : null}

          <ScrollView keyboardShouldPersistTaps="handled" className="mt-3">
            {loading ? (
              <Text accessibilityLiveRegion="polite" className="text-sm text-slate-600 p-3">Loading listings…</Text>
            ) : listError ? (
              <View className="gap-2 py-3">
                <Text accessibilityRole="alert" className="text-sm text-red-800">{listError}</Text>
                <Button title="Retry listings" variant="secondary" onPress={() => {
                  setListError("");
                  setLoading(true);
                  setRetry((count) => count + 1);
                }} />
              </View>
            ) : vehicles.length === 0 ? (
              <Text className="text-sm text-slate-600 p-3">{search.trim() ? "No matching listings. Try a different search." : "No listings are available to message."}</Text>
            ) : vehicles.map((vehicle) => (
              <Pressable
                key={vehicle.id}
                accessibilityRole="button"
                accessibilityLabel={`Message seller for ${vehicle.title}`}
                accessibilityState={{ busy: connectingId === vehicle.id, disabled: !!connectingId }}
                disabled={!!connectingId}
                onPress={() => void openConversation(vehicle)}
                className="flex-row items-center gap-3 px-2 py-3 border-b border-slate-100"
              >
                <Ionicons name="chatbubble-outline" size={19} color="#1D4ED8" />
                <View className="flex-1">
                  <Text className="font-bold text-slate-900">{vehicle.title}</Text>
                  <Text className="text-xs text-slate-600 mt-0.5">{connectingId === vehicle.id ? "Opening conversation…" : [vehicle.dealershipName, vehicle.city].filter(Boolean).join(" · ")}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
