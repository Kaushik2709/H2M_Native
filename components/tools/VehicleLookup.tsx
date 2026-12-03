import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { vehicleService } from "@/services/vehicle.service";
import type { Vehicle } from "@/types";

export function VehicleLookup({ disabled, onSelect }: { disabled: boolean; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Vehicle[]>([]);
  const [selected, setSelected] = useState<Vehicle>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const search = async () => {
    setBusy(true);
    setError("");
    const result = await vehicleService.getVehicles({ search: query.trim(), limit: 10 });
    setResults(result.data?.items || []);
    if (!result.success || !result.data?.items?.length) setError(result.error || "No matching vehicles found.");
    setBusy(false);
  };
  return (
    <View className="gap-2">
      <TextInput accessibilityLabel="Find a vehicle by make or model" placeholder="Make or model" value={query} onChangeText={setQuery}
        editable={!disabled && !busy} className="rounded-xl border border-slate-200 bg-white p-3" />
      <Button title="Find vehicles" variant="secondary" loading={busy} disabled={disabled || !query.trim()} onPress={() => void search()} />
      {error ? <Text accessibilityLiveRegion="polite">{error}</Text> : null}
      {selected ? <Text accessibilityLiveRegion="polite" className="font-bold text-slate-800">Selected: {selected.title}</Text> : null}
      {results.map((vehicle) => <Button key={vehicle.id} title={vehicle.title} variant="ghost" size="sm" disabled={disabled}
        onPress={() => { setSelected(vehicle); onSelect(vehicle.id); setResults([]); }} />)}
    </View>
  );
}
