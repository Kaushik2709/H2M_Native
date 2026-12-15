import { Sheet, CheckRow } from "@/components/ui/Sheet";
import { dayLabel, timeLabel, INSPECTION_STATUS_LABEL } from "@/lib/inspections";
import { useEffect, useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import {
  inspectionService,
  type Inspection,
  type InspectionProviderOption,
} from "@/services/inspection.service";
import { formatINR } from "@/utils/formatters";

const ongoing = (item: Inspection) => item.status === "requested" || item.status === "confirmed";

export function InspectionSummary({ item }: { item: Inspection }) {
  return (
    <View className="gap-1">
      <Text className="font-bold text-slate-900">{item.vehicle?.title || "Independent inspection"}</Text>
      <Text>
        {item.provider?.name} · {item.date} · {item.time}
      </Text>
      <Text className="self-start bg-market-light text-market-accent-ink p-2 rounded-full">
        {INSPECTION_STATUS_LABEL[item.status]} · {formatINR(item.price)} · {item.paymentStatus}
      </Text>
      {item.reportUrl?.startsWith("https://") ? (
        <Text
          accessibilityRole="link"
          className="text-market-primary-strong underline"
          onPress={() => {
            const url = item.reportUrl;
            if (url) void Linking.openURL(url).catch(() => {});
          }}
        >
          View report
        </Text>
      ) : null}
    </View>
  );
}

export function InspectionBooking({
  vehicleId,
  car,
  autoOpen,
}: {
  vehicleId: string;
  car: string;
  autoOpen: boolean;
}) {
  const [options, setOptions] = useState<InspectionProviderOption[]>([]);
  const [items, setItems] = useState<Inspection[]>([]);
  const [providerId, setProviderId] = useState("");
  const [slot, setSlot] = useState<{ date: string; time: string }>();
  const [notes, setNotes] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [open, setOpen] = useState(autoOpen);
  const [date, setDate] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [cancel, setCancel] = useState<Inspection>();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const provider = options.find((option) => option.id === providerId);
  const active = items.find(ongoing);

  useEffect(() => {
    let current = true;
    void Promise.all([inspectionService.mine(vehicleId), inspectionService.options(vehicleId)]).then(
      ([mine, options]) => {
        if (!current) return;
        setLoading(false);
        if (mine.success && Array.isArray(mine.data)) {
          setItems(mine.data);
          if (mine.data.some(ongoing)) setOpen(false);
        }
        if (options.success) setOptions(options.data?.providers || []);
        if (!mine.success || !options.success)
          setError(mine.error || options.error || "Could not load inspections.");
      },
    );
    return () => {
      current = false;
    };
  }, [vehicleId, attempt]);

  const book = async () => {
    if (!provider || !slot || !accepted || busy) return;
    setBusy(true);
    setError("");
    const response = await inspectionService.book({
      vehicleId,
      providerId,
      ...slot,
      acceptTerms: true,
      notes: notes.trim() || undefined,
    });
    setBusy(false);
    if (!response.success || !response.data) {
      if (
        response.code === "slot_taken" ||
        response.code === "inspection_exists" ||
        response.code === "inspection_unavailable"
      ) {
        setProviderId("");
        setSlot(undefined);
        setAccepted(false);
        setLoading(true);
        setAttempt((v) => v + 1);
      }
      setError(
        response.code === "slot_taken"
          ? "That slot was just taken. Choose another time."
          : response.code === "inspection_exists"
            ? "You already have an inspection for this vehicle."
            : response.error || "Could not book the inspection.",
      );
      return;
    }
    const booked = response.data;
    setItems((previous) => [booked, ...previous]);
    setOpen(false);
    setProviderId("");
    setSlot(undefined);
    setAccepted(false);
    setNotes("");
    setResult(
      "Inspection requested. We'll confirm the inspector and tell you here and by notification. The dealer has been told to keep the car at the showroom.",
    );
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
    setItems((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
    setCancel(undefined);
    setLoading(true);
    setAttempt((v) => v + 1);
    setResult("Inspection cancelled.");
  };

  const noProvider =
    "No inspector is available for this car yet. Ask the dealer about an inspection in chat.";
  const times = provider?.slots.find((day) => day.date === date)?.times ?? [];
  return (
    <View className="mx-4 mt-4 gap-3 bg-white rounded-3xl border border-market-line p-5">
      <Text accessibilityRole="header" className="text-lg font-display">
        {active ? "Independent inspection" : "Book an inspection"}
      </Text>
      {active ? (
        <>
          <InspectionSummary item={active} />
          <Button
            title="Cancel inspection"
            variant="outline"
            onPress={() => {
              setError("");
              setCancel(active);
            }}
          />
        </>
      ) : (
        <>
          <Text className="font-sans text-market-muted leading-6">
            Want a mechanic&apos;s view first? An independent inspector can check this car at the showroom
            before you visit.
          </Text>
          {!loading && !options.length && !error ? (
            <Text>{noProvider}</Text>
          ) : (
            <Button
              title="Book an inspection"
              variant="outline"
              loading={loading}
              onPress={() => setOpen(true)}
            />
          )}
        </>
      )}
      {open && !active && (
        <Sheet
          title="Book an independent inspection"
          icon="construct-outline"
          onClose={busy ? undefined : () => setOpen(false)}
        >
          <Text className="text-market-muted leading-6">
            An inspector checks {car} at the dealer&apos;s showroom before you visit and sends you the report.
            Optional.
          </Text>
          {loading ? (
            <Text>Loading availability…</Text>
          ) : !options.length && !error ? (
            <Text>{noProvider}</Text>
          ) : (
            options.map((option) => (
              <Button
                key={option.id}
                title={[
                  option.name,
                  option.areas,
                  formatINR(option.price) + " paid to the inspector at the inspection",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                variant={provider === option ? "soft" : "outline"}
                onPress={() => {
                  setProviderId(option.id);
                  setAccepted(false);
                  setDate(option.slots.find((day) => day.times.length)?.date || "");
                  setSlot(undefined);
                }}
              />
            ))
          )}
          {provider && (
            <>
              <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
                {provider.slots.map((day) => (
                  <Button
                    key={day.date}
                    title={dayLabel(day.date)}
                    size="sm"
                    disabled={!day.times.length}
                    variant={date === day.date ? "primary" : "outline"}
                    onPress={() => {
                      setDate(day.date);
                      setSlot(undefined);
                    }}
                  />
                ))}
              </ScrollView>
              <View className="flex-row flex-wrap gap-2">
                {times.length ? (
                  times.map((time) => (
                    <Button
                      key={time}
                      size="sm"
                      title={timeLabel(time)}
                      variant={slot?.time === time ? "primary" : "outline"}
                      onPress={() => setSlot({ date, time })}
                    />
                  ))
                ) : (
                  <Text>No free times this week</Text>
                )}
              </View>
              <Input
                label="Anything to look at closely? (optional)"
                value={notes}
                onChangeText={setNotes}
                multiline
              />
              <CheckRow checked={accepted} onChange={setAccepted} label={provider.terms} />
            </>
          )}
          {!!error && (
            <Text accessibilityRole="alert" className="text-red-800">
              {error}
            </Text>
          )}
          <Button
            title={provider && slot ? "Book for " + formatINR(provider.price) : "Book inspection"}
            disabled={loading || !accepted || !slot}
            loading={busy}
            onPress={book}
          />
        </Sheet>
      )}
      {items
        .filter((item) => !ongoing(item))
        .map((item) => (
          <InspectionSummary item={item} key={item.id} />
        ))}
      {result ? <Text accessibilityLiveRegion="polite">{result}</Text> : null}
      {!!error && !loading && !open && !cancel && (
        <Button
          title="Refresh inspections"
          variant="ghost"
          onPress={() => {
            setError("");
            setLoading(true);
            setAttempt((v) => v + 1);
          }}
        />
      )}
      {error && !cancel && !open ? (
        <Text accessibilityRole="alert" className="text-red-800">
          {error}
        </Text>
      ) : null}
      <ConfirmDialog
        visible={Boolean(cancel)}
        title="Cancel inspection?"
        description="This releases the appointment."
        confirmLabel="Cancel inspection"
        cancelLabel="Keep appointment"
        destructive
        loading={busy}
        onCancel={() => {
          if (!busy) {
            setCancel(undefined);
            setError("");
          }
        }}
        onConfirm={() => void confirmCancel()}
      >
        {error ? (
          <Text accessibilityRole="alert" className="text-red-800">
            {error}
          </Text>
        ) : null}
      </ConfirmDialog>
    </View>
  );
}
