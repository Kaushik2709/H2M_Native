import { useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { inspectionService, type Inspection, type InspectionProviderOption } from "@/services/inspection.service";
import { formatINR } from "@/utils/formatters";

const ongoing = (item: Inspection) => item.status === "requested" || item.status === "confirmed";

export function InspectionSummary({ item }: { item: Inspection }) {
  return (
    <View className="gap-1">
      <Text className="font-bold text-slate-900">{item.vehicle?.title || "Independent inspection"}</Text>
      <Text>{item.provider?.name} · {item.date} · {item.time}</Text>
      <Text className="capitalize">{item.status.replaceAll("_", " ")} · {formatINR(item.price)} · {item.paymentStatus}</Text>
      {item.reportUrl?.startsWith("https://") ? (
        <Text accessibilityRole="link" className="text-blue-800 underline"
          onPress={() => { const url = item.reportUrl; if (url) void Linking.openURL(url).catch(() => {}); }}>
          Open inspection report
        </Text>
      ) : null}
    </View>
  );
}

export function InspectionBooking({ vehicleId, available = true }: { vehicleId: string; available?: boolean }) {
  const [options, setOptions] = useState<InspectionProviderOption[]>([]);
  const [items, setItems] = useState<Inspection[]>([]);
  const [providerId, setProviderId] = useState("");
  const [slot, setSlot] = useState<{ date: string; time: string }>();
  const [notes, setNotes] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [open, setOpen] = useState(false);
  const [cancel, setCancel] = useState<Inspection>();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const provider = options.find((option) => option.id === providerId);
  const active = items.find(ongoing);

  useEffect(() => {
    let current = true;
    void inspectionService.mine(vehicleId).then((response) => {
      if (current && response.success && Array.isArray(response.data)) setItems(response.data);
    });
    return () => { current = false; };
  }, [vehicleId]);

  const start = async () => {
    setBusy(true);
    setError("");
    setResult("");
    const response = await inspectionService.options(vehicleId);
    setBusy(false);
    if (!response.success) {
      setError(response.error || "Could not load inspection availability.");
      return;
    }
    setOptions(response.data?.providers || []);
    setOpen(true);
  };

  const book = async () => {
    if (!provider || !slot || !accepted || busy) return;
    setBusy(true);
    setError("");
    const response = await inspectionService.book({ vehicleId, providerId, ...slot, acceptTerms: true, notes: notes.trim() || undefined });
    setBusy(false);
    if (!response.success || !response.data) {
      setError(response.error || "Could not book the inspection.");
      return;
    }
    const booked = response.data;
    setItems((previous) => [booked, ...previous]);
    setOpen(false);
    setProviderId("");
    setSlot(undefined);
    setAccepted(false);
    setNotes("");
    setResult("Inspection requested. The team will confirm the appointment.");
  };

  const confirmCancel = async () => {
    if (!cancel || busy) return;
    setBusy(true);
    setError("");
    const response = await inspectionService.cancel(cancel.id);
    setBusy(false);
    if (!response.success || !response.data) {
      setError(response.error || "Could not cancel the inspection.");
      return;
    }
    const updated = response.data;
    setItems((previous) => previous.map((item) => item.id === updated.id ? updated : item));
    setCancel(undefined);
    setResult("Inspection cancelled.");
  };

  if (!available && !items.length && !result) return null;

  return (
    <View className="mx-4 mt-4 gap-3 bg-white rounded-2xl border border-slate-200 p-4">
      <Text accessibilityRole="header" className="text-lg font-bold">Independent inspection</Text>
      {active ? <>
        <InspectionSummary item={active} />
        <Button title="Cancel inspection" variant="secondary" onPress={() => { setError(""); setCancel(active); }} />
      </> : available ? <Button title={open ? "Close booking form" : "Check inspection availability"} variant="secondary"
        loading={busy && !open && !cancel} onPress={() => open ? setOpen(false) : void start()} /> : null}
      {open && !active ? (
        <View className="gap-3">
          {options.length ? options.map((option) => (
            <Button key={option.id} title={`${option.name} · ${formatINR(option.price)}`}
              variant={option.id === providerId ? "primary" : "secondary"}
              onPress={() => { setProviderId(option.id); setSlot(undefined); setAccepted(false); }} />
          )) : <Text>No inspection providers are available for this listing.</Text>}
          {provider ? <>
            <Text>{provider.areas}</Text>
            {provider.slots.length ? provider.slots.map(({ date, times }) => (
              <View key={date} className="gap-1">
                <Text className="font-semibold">{date}</Text>
                <View className="flex-row flex-wrap gap-2">{times.map((time) => (
                  <Button key={time} title={time} size="sm" variant={slot?.date === date && slot.time === time ? "primary" : "secondary"}
                    onPress={() => setSlot({ date, time })} />
                ))}</View>
              </View>
            )) : <Text>No appointment slots are available.</Text>}
            <Input label="Notes for the inspector (optional)" value={notes} onChangeText={setNotes} multiline />
            <Text className="text-slate-700">{provider.terms}</Text>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: accepted }}
              onPress={() => setAccepted(!accepted)} className="py-2">
              <Text>{accepted ? "☑" : "☐"} I accept the inspection terms. The fee is {formatINR(provider.price)}.</Text>
            </Pressable>
            <Button title="Request inspection" disabled={!accepted || !slot} loading={busy} onPress={() => void book()} />
          </> : null}
        </View>
      ) : null}
      {items.filter((item) => !ongoing(item)).map((item) => <InspectionSummary item={item} key={item.id} />)}
      {result ? <Text accessibilityLiveRegion="polite">{result}</Text> : null}
      {error && !cancel ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      <ConfirmDialog visible={Boolean(cancel)} title="Cancel inspection?" description="This releases the appointment."
        confirmLabel="Cancel inspection" cancelLabel="Keep appointment" destructive loading={busy}
        onCancel={() => { if (!busy) { setCancel(undefined); setError(""); } }} onConfirm={() => void confirmCancel()}>
        {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      </ConfirmDialog>
    </View>
  );
}
