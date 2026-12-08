import { useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { FormHeading } from "@/components/ui/WorkflowForm";
import type { VehicleSpec } from "@/types";

const tabs = ["Engine", "Dimensions", "Features", "Colors", "Safety"] as const;
export const specTransmission = (spec: VehicleSpec) =>
  typeof spec.transmission === "string" ? spec.transmission : spec.transmission?.type;
export const specName = (spec: VehicleSpec) =>
  spec.displayName || [spec.year, spec.brand, spec.model, spec.variant].filter(Boolean).join(" ");

function displayFeature(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, enabled]) => {
    const label = key.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ");
    if (enabled === true) return [label];
    if ((typeof enabled === "number" && enabled > 0) || typeof enabled === "string") return [`${label}: ${enabled}`];
    return displayFeature(enabled);
  });
}

export function FactorySpecs({ spec, onClear }: { spec: VehicleSpec; onClear: () => void }) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Engine");
  const engine = spec.engine;
  const fuel = spec.fuel;
  const dims = spec.dimensions;
  const units = (value: unknown, unit: string) => value == null || value === "" ? undefined : `${value} ${unit}`;
  const rows = tab === "Engine" ? [
    ["Displacement", units(engine?.cc ?? engine?.displacement, "cc")], ["Maximum power", engine?.maxPower],
    ["Maximum torque", engine?.maxTorque], ["Top speed", units(engine?.topSpeed, "km/h")], ["Fuel", spec.fuelType ?? fuel?.type],
    ["Transmission", specTransmission(spec)], ["City mileage", units(fuel?.mileageCity, "km/l")], ["Tank capacity", units(fuel?.tankCapacity, "L")],
  ] : tab === "Dimensions" ? [
    ["Length", units(dims?.length, "mm")], ["Width", units(dims?.width, "mm")], ["Height", units(dims?.height, "mm")],
    ["Ground clearance", units(dims?.groundClearance, "mm")], ["Wheelbase", units(dims?.wheelbase, "mm")],
    ["Boot volume", units(dims?.bootSpace, "L")], ["Seating", spec.capacity?.seating], ["Kerb weight", units(dims?.kerbWeight, "kg")],
  ] : [];
  const groups = ["comfort", "convenience", "entertainment", "exterior"].map((group) => ({
    group, items: displayFeature(Array.isArray(spec.features) ? undefined : spec.features?.[group]),
  })).filter(({ items }) => items.length);
  const safety = displayFeature(spec.safety);
  const sources = (spec.aiInfo?.sourceUrls || spec.sourceUrls || []).filter((url) => /^https?:\/\//i.test(url)).slice(0, 3);

  return <View className="gap-3 border-l-4 border-market-green bg-white p-4">
    <Text className="font-semibold text-market-green">{spec.aiInfo?.isVerified ? "Verified catalogue" : "Web sourced"}</Text>
    <FormHeading>{specName(spec)}</FormHeading>
    <Text className="text-market-muted">{[spec.fuelType || fuel?.type, specTransmission(spec), units(engine?.cc ?? engine?.displacement, "cc"), spec.bodyType ?? spec.body?.type].filter(Boolean).join(" · ")}</Text>
    {!spec.aiInfo?.isVerified ? <Text className="text-market-muted">Check that these specifications match your exact trim.</Text> : null}
    <Button title="Clear selection" onPress={onClear} variant="secondary" size="sm" />
    <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
      {tabs.map((item) => <Button key={item} title={item} size="sm" variant={tab === item ? "primary" : "secondary"}
        accessibilityState={{ selected: tab === item }} onPress={() => setTab(item)} />)}
    </ScrollView>
    {rows.map(([label, value]) => <View key={label} className="flex-row justify-between gap-2 border-b border-market-line pb-2">
      <Text className="flex-1 text-market-muted">{label}</Text><Text className="flex-1 text-right font-semibold text-market-ink">{value == null ? "N/A" : String(value)}</Text>
    </View>)}
    {tab === "Features" && (groups.length ? groups.map(({ group, items }) => <View key={group} className="gap-1">
      <Text className="font-bold capitalize text-market-ink">{group}</Text>
      {items.map((item, index) => <Text key={index} className="text-market-muted">{item}</Text>)}
    </View>) : <Text className="text-market-muted">Factory features unavailable.</Text>)}
    {tab === "Colors" && (spec.colors?.length ? spec.colors.map((color) => <View key={color.name} className="flex-row items-center gap-2">
      {color.hexCode ? <View style={{ height: 16, width: 16, borderRadius: 8, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: color.hexCode }} /> : null}
      <Text className="text-market-ink">{color.name}{color.isPremium || color.premium ? " · Premium" : ""}</Text>
    </View>) : <Text className="text-market-muted">Factory colors unavailable.</Text>)}
    {tab === "Safety" && <View className="flex-row flex-wrap gap-2">
      {safety.length ? safety.map((item, index) => <Text key={index} className="rounded-lg bg-slate-100 p-2 text-market-ink">{item}</Text>) :
        <Text className="text-market-muted">Safety features unavailable.</Text>}
    </View>}
    {sources.map((url, index) => <Button key={url} title={`Specification source ${index + 1}`} variant="ghost" size="sm"
      onPress={() => { void Linking.openURL(url).catch(() => {}); }} />)}
  </View>;
}
