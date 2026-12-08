import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ListingPhoto } from "@/components/ui/ListingPhoto";
import { FormError, FormHeading } from "@/components/ui/WorkflowForm";
import { useToast } from "@/components/ui/ToastBanner";
import { authService } from "@/services/auth.service";
import { vehicleService } from "@/services/vehicle.service";
import { requestRoute } from "@/services/route-request";
import type { Vehicle, VehicleListResult } from "@/types";

const ratingLabels = {
  overallRating: "Overall", designRating: "Design", performanceRating: "Performance", comfortRating: "Comfort",
  featuresRating: "Features", safetyRating: "Safety", valueRating: "Value",
};
type Rating = keyof typeof ratingLabels;
const defaultRatings = Object.fromEntries(Object.keys(ratingLabels).map((key) => [key, 7])) as Record<Rating, number>;
const textLabels = {
  title: "Review title *", summary: "Summary *", fullReview: "Full review *", verdict: "Verdict",
  idealBuyer: "Ideal buyer", comparisonNotes: "Comparison notes", videoUrl: "Video URL",
};
type TextField = keyof typeof textLabels;
const defaultText = Object.fromEntries(Object.keys(textLabels).map((key) => [key, ""])) as Record<TextField, string>;
const listLabels = { pros: "Pros", cons: "Cons", competitors: "Competitors" };
type ListField = keyof typeof listLabels;
type Item = { id: number; text: string };

function RatingSlider({ label, value, onChange, disabled }: { label: string; value: number; onChange: (n: number) => void; disabled: boolean }) {
  const width = useRef(0);
  const proportion = (value - 1) / 9;
  const color = value >= 8 ? "#176648" : value >= 6 ? "#89540B" : "#AA3935";
  const move = (x: number) => {
    if (width.current) onChange(Math.max(1, Math.min(10, 1 + Math.round(x / width.current * 18) / 2)));
  };
  return <View className="gap-1 border-b border-market-line pb-2">
    <View className="flex-row items-center justify-between">
      <Text className="font-semibold text-market-ink">{label}</Text>
      <Text style={{ color, fontWeight: "700" }}>{value.toFixed(1)} / 10</Text>
    </View>
    <View className="flex-row items-center gap-3">
      <Button title="−" accessibilityLabel={`Decrease ${label} rating`} variant="secondary" size="sm" disabled={disabled || value <= 1}
        onPress={() => onChange(value - 0.5)} />
      <View className="h-11 flex-1 justify-center"
        accessible accessibilityRole="adjustable" accessibilityLabel={`${label} rating`}
        accessibilityValue={{ min: 1, max: 10, now: value }} accessibilityState={{ disabled }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (!disabled) onChange(Math.max(1, Math.min(10, value + (nativeEvent.actionName === "increment" ? 0.5 : -0.5))));
        }}
        onLayout={({ nativeEvent }) => { width.current = nativeEvent.layout.width; }}
        onStartShouldSetResponder={() => !disabled} onResponderGrant={({ nativeEvent }) => move(nativeEvent.locationX)}
        onResponderMove={({ nativeEvent }) => move(nativeEvent.locationX)}>
        <View pointerEvents="none" className="h-2 rounded-full bg-slate-200">
          <View style={{ width: `${proportion * 100}%`, height: 8, borderRadius: 4, backgroundColor: color }} />
          <View style={{ left: `${proportion * 100}%`, position: "absolute", top: -5, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: color }} />
        </View>
      </View>
      <Button title="+" accessibilityLabel={`Increase ${label} rating`} variant="secondary" size="sm" disabled={disabled || value >= 10}
        onPress={() => onChange(value + 0.5)} />
    </View>
  </View>;
}

function VehicleSummary({ vehicle }: { vehicle: Vehicle }) {
  return <View className="flex-row gap-3">
    <ListingPhoto uri={vehicle.images?.[0]} label={vehicle.title} style={{ width: 112, height: 78, borderRadius: 9 }} />
    <View className="flex-1 gap-1">
      <Text className="font-bold text-market-ink">{vehicle.title}</Text>
      <Text className="text-market-muted">{[vehicle.brand, vehicle.model].filter(Boolean).join(" ")} · {[vehicle.year, vehicle.city].filter(Boolean).join(" · ")}</Text>
    </View>
  </View>;
}

export function ExpertReviewForm({ vehicleId }: { vehicleId?: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [vehicle, setVehicle] = useState<Vehicle>();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Vehicle[]>([]);
  const [searched, setSearched] = useState(false);
  const [lookingUp, setLookingUp] = useState(Boolean(vehicleId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ratings, setRatings] = useState(defaultRatings);
  const [fields, setFields] = useState(defaultText);
  const [lists, setLists] = useState<Record<ListField, Item[]>>({
    pros: [{ id: 1, text: "" }], cons: [{ id: 2, text: "" }], competitors: [{ id: 3, text: "" }],
  });
  const nextItem = useRef(4);
  const lock = useRef(false);
  const searchGeneration = useRef(0);
  const [draft, setDraft] = useState<{ id: string; payload: string }>();

  useEffect(() => {
    if (!vehicleId) return;
    let current = true;
    setLookingUp(true);
    void vehicleService.getVehicleById(vehicleId, true).then((result) => {
      if (!current) return;
      if (result.success && result.data) setVehicle(result.data);
      else setError(result.error || "Could not load this vehicle. Search for a vehicle below.");
      setLookingUp(false);
    });
    return () => { current = false; };
  }, [vehicleId]);

  const search = async () => {
    const text = query.trim();
    if (!text) return;
    const generation = ++searchGeneration.current;
    setLookingUp(true);
    setSearched(true);
    setError("");
    setResults([]);
    const result = await requestRoute<VehicleListResult>({ path: `/api/vehicles?search=${encodeURIComponent(text)}&limit=10` });
    if (generation !== searchGeneration.current) return;
    if (result.success && Array.isArray(result.data?.items)) setResults(result.data.items);
    else setError(result.error || "Could not search vehicles.");
    setLookingUp(false);
  };

  const save = async (publish: boolean) => {
    if (!vehicle || lock.current) return;
    const copy = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.trim()])) as Record<TextField, string>;
    if (!copy.title || !copy.summary || !copy.fullReview) {
      setError("Enter a title, summary and full review.");
      return;
    }
    const entries = Object.fromEntries(Object.entries(lists).map(([key, values]) => [key, values.map((item) => item.text.trim()).filter(Boolean)]));
    const body = { vehicleId: vehicle.id, ...ratings, ...copy, ...entries };
    const payload = JSON.stringify(body);
    const identity = authService.getIdentityVersion();
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      let id = draft?.id;
      if (!id) {
        const created = await requestRoute<{ id: string }>({ path: "/api/reviews/expert", method: "POST", body });
        if (identity !== authService.getIdentityVersion()) return;
        if (!created.success || !created.data?.id) {
          setError(created.error || "Could not save the review.");
          return;
        }
        id = created.data.id;
        setDraft({ id, payload });
      } else if (draft?.payload !== payload) {
        const updated = await requestRoute({ path: `/api/reviews/expert/${encodeURIComponent(id)}`, method: "PUT", body });
        if (identity !== authService.getIdentityVersion()) return;
        if (!updated.success) {
          setError(updated.error || "Could not update the saved draft.");
          return;
        }
        setDraft({ id, payload });
      }
      if (publish) {
        const published = await requestRoute({ path: `/api/reviews/expert/${encodeURIComponent(id)}/publish`, method: "POST" });
        if (identity !== authService.getIdentityVersion()) return;
        if (!published.success) {
          setError(`Draft saved. ${published.error || "Could not publish the review."} Retry publishing from this form.`);
          return;
        }
      }
      showToast(publish ? "Expert review published" : "Expert review saved as draft", undefined, "success");
      router.replace("/admin");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  };

  const resetSelection = () => { setVehicle(undefined); setError(""); };
  const editorialField = (key: TextField) => <Input key={key} label={textLabels[key]} value={fields[key]}
    editable={!busy} multiline={key !== "title" && key !== "videoUrl"} autoCapitalize={key === "videoUrl" ? "none" : undefined}
    placeholder={key === "summary" ? "Summarise the review in 2–3 sentences." : key === "videoUrl" ? "YouTube or Vimeo URL" : undefined}
    onChangeText={(value) => setFields((current) => ({ ...current, [key]: value }))} />;

  return <KeyboardAvoidingView className="flex-1 bg-market-canvas" behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", padding: 18, paddingBottom: 40, gap: 16 }}>
      <Text accessibilityRole="header" className="text-3xl font-black text-market-ink">Expert review</Text>
      {!vehicle ? <>
        <FormHeading>Select a vehicle</FormHeading>
        <Input label="Search by vehicle name, make or model" value={query} onChangeText={setQuery} returnKeyType="search" onSubmitEditing={() => void search()} />
        <Button title="Search" disabled={!query.trim() || lookingUp} loading={lookingUp && searched} onPress={() => void search()} />
        {lookingUp && !searched ? <ActivityIndicator accessibilityLabel="Loading selected vehicle" /> : null}
        {!lookingUp && searched && !results.length && !error ? <Text className="text-market-muted">No matching vehicles found.</Text> : null}
        {results.map((row) => <View key={row.id} className="gap-2 border-b border-market-line py-2">
          <VehicleSummary vehicle={row} />
          <View className="self-start"><Button title="Select" accessibilityLabel={`Select ${row.title}`} size="sm" variant="secondary"
            onPress={() => { setVehicle(row); setError(""); }} /></View>
        </View>)}
        <FormError>{error}</FormError>
      </> : <>
        <VehicleSummary vehicle={vehicle} />
        {!draft ? <View className="self-start"><Button title="Change" size="sm" variant="secondary" disabled={busy} onPress={resetSelection} /></View> : null}
        <FormHeading>Ratings</FormHeading>
        {(Object.keys(ratingLabels) as Rating[]).map((key) => <RatingSlider key={key} label={ratingLabels[key]} value={ratings[key]} disabled={busy}
          onChange={(value) => setRatings((current) => ({ ...current, [key]: value }))} />)}
        <FormHeading>Editorial review</FormHeading>
        {(["title", "summary", "fullReview", "verdict", "idealBuyer"] as const).map(editorialField)}
        {(Object.keys(listLabels) as ListField[]).map((key) => <View key={key} className="gap-2 border-t border-market-line pt-3">
          <FormHeading>{listLabels[key]}</FormHeading>
          {lists[key].map((item, index) => <View key={item.id} className="gap-1">
            <Input label={`${listLabels[key]} ${index + 1}`} value={item.text} editable={!busy}
              onChangeText={(text) => setLists((current) => ({ ...current, [key]: current[key].map((row) => row.id === item.id ? { ...row, text } : row) }))} />
            <View className="self-start"><Button title={`Remove ${listLabels[key].toLowerCase()} entry ${index + 1}`} size="sm" variant="ghost" disabled={busy}
              onPress={() => setLists((current) => ({ ...current, [key]: current[key].filter((row) => row.id !== item.id) }))} /></View>
          </View>)}
          <View className="self-start"><Button title={`Add ${listLabels[key].toLowerCase()} entry`} size="sm" variant="secondary" disabled={busy} onPress={() => {
            const entry = { id: nextItem.current++, text: "" };
            setLists((current) => ({ ...current, [key]: [...current[key], entry] }));
          }} /></View>
        </View>)}
        {(["comparisonNotes", "videoUrl"] as const).map(editorialField)}
        <FormError>{error}</FormError>
        <View className="flex-row flex-wrap gap-2">
          <Button title="Save as Draft" variant="secondary" disabled={busy} onPress={() => void save(false)} />
          <Button title={draft ? "Retry publishing" : "Publish Review"} loading={busy} onPress={() => void save(true)} />
          <Button title="Cancel" variant="ghost" disabled={busy || Boolean(draft)} onPress={resetSelection} />
        </View>
      </>}
    </ScrollView>
  </KeyboardAvoidingView>;
}
