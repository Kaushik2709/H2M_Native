import { useState } from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Market } from "@/constants/marketplace";
import { Sheet, CheckRow } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import {
  ALL_CAR_HISTORY_ITEMS,
  CAR_HISTORY_ITEMS,
  toggleHistoryItem,
  historySavedText,
  type CarHistorySource,
} from "@/lib/car-history";
import { requestRoute } from "@/services/route-request";

export function CarHistory({
  id,
  name,
  source,
  signIn,
}: {
  id: string;
  name: string;
  source: CarHistorySource;
  signIn?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(ALL_CAR_HISTORY_ITEMS);
  const [ack, setAck] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function record(action: "view" | "pay") {
    if (busy) return;
    if (signIn) return signIn();
    if (action === "view") {
      setOpen(true);
      setAck(false);
      setSaved(false);
      setItems(ALL_CAR_HISTORY_ITEMS);
    }
    setBusy(true);
    setError("");
    const result = await requestRoute({
      path: `/api/vehicles/${encodeURIComponent(id)}/history-requests`,
      method: "POST",
      timeoutMs: 20000,
      body: { action, source, items: action === "pay" ? items : undefined },
    });
    setBusy(false);
    if (!result.success) setError(result.error || "Could not save your request.");
    else if (action === "pay") setSaved(true);
  }
  const close = () => setOpen(false);
  return (
    <View
      className={
        source === "chat"
          ? "rounded-2xl p-4 gap-3 bg-market-light"
          : "rounded-2xl p-4 gap-3 bg-market-surface2 border border-market-line"
      }
    >
      <View className="flex-row gap-3">
        <Ionicons name="time-outline" size={21} color={Market.primaryStrong} />
        <View className="flex-1 gap-1">
          <Text className="font-semibold text-market-ink">
            {source === "chat" ? "H2M Car History" : "Vehicle history"}
          </Text>
          <Text className="text-xs text-market-muted">
            {source === "chat" ? name : "RC transfer history, service record and more · paid report"}
          </Text>
        </View>
      </View>
      <Button title="View vehicle history" variant="outline" size="sm" onPress={() => record("view")} />
      {open && (
        <Sheet
          title="H2M Car History"
          icon="time-outline"
          badge="PAID REPORT"
          onClose={busy ? undefined : close}
        >
          <Text className="font-semibold text-market-ink">{name}</Text>
          {saved ? (
            <>
              <Text className="font-sans leading-6">{historySavedText(name)}</Text>
              <Button title="Done" onPress={close} />
            </>
          ) : (
            <>
              <Text className="text-market-muted font-sans leading-6">
                A full history of this car from official records and the dealer&apos;s papers. Choose what you
                want in the report.
              </Text>
              <View>
                {CAR_HISTORY_ITEMS.map(({ value, label }) => (
                  <CheckRow
                    key={value}
                    label={label}
                    checked={items.includes(value)}
                    onChange={(next) => setItems((current) => toggleHistoryItem(current, value, next))}
                  />
                ))}
              </View>
              <View className="border-t border-market-line pt-2">
                <CheckRow
                  label="I understand this is a paid report. I'll see the price and pay before it's unlocked."
                  checked={ack}
                  onChange={setAck}
                />
              </View>
              {!!error && (
                <Text accessibilityRole="alert" className="text-red-800">
                  {error}
                </Text>
              )}
              <Button
                title="Continue to payment"
                disabled={!ack || !items.length}
                loading={busy}
                onPress={() => record("pay")}
              />
              <Button title="Not now" variant="outline" disabled={busy} onPress={close} />
            </>
          )}
        </Sheet>
      )}
    </View>
  );
}
