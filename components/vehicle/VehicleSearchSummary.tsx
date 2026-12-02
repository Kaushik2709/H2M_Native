import { StyleSheet, Text, View } from "react-native";
import { Market } from "@/constants/marketplace";
import type { VehicleListResult } from "@/types";
import { formatCompactINR } from "@/utils/formatters";

const label = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const km = (value: number) => `${value.toLocaleString("en-IN")} km`;

const filters = {
  vehicleType: (value: string) => value === "car" ? "Cars" : value === "bike" ? "Bikes" : label(value),
  brand: label,
  model: label,
  variant: label,
  city: label,
  bodyType: label,
  fuelType: label,
  transmission: label,
  minSeats: (value: number) => `${value}+ seats`,
  minPrice: (value: number) => `From ${formatCompactINR(value)}`,
  maxPrice: (value: number) => `Up to ${formatCompactINR(value)}`,
  minYear: (value: number) => `${value} or newer`,
  maxYear: (value: number) => `${value} or older`,
  minKm: (value: number) => `From ${km(value)}`,
  maxKm: (value: number) => `Up to ${km(value)}`,
  maxOwners: (value: number) => `Up to ${value} ${value === 1 ? "owner" : "owners"}`,
  color: label,
  listedWithinDays: (value: number) => `Listed in the last ${value} ${value === 1 ? "day" : "days"}`,
  registrationState: (value: string) => `Registered in ${value}`,
  classTags: (values: string[]) => values.map(label).join(", "),
  excludeBrands: (values: string[]) => `Exclude ${values.join(", ")}`,
  excludeFuelTypes: (values: string[]) => `Exclude ${values.join(", ")}`,
  accidentFree: () => "Accident-free",
  floodFree: () => "Flood-free",
  rcVerified: () => "RC verified",
  negotiable: () => "Negotiable",
};

export function VehicleSearchSummary({ result }: { result: VehicleListResult }) {
  const { search } = result;
  const applied = search?.understood ?? result.interpretedFilters ?? result.appliedFilters;
  const chips = Object.entries(filters).flatMap(([key, format]) => {
    const value = applied?.[key];
    // Formatters are keyed to their corresponding catalog response fields.
    return value && (!Array.isArray(value) || value.length) ? [{ key, text: (format as (entry: typeof value) => string)(value) }] : [];
  });
  if (result.needsVehicleDetails || (!chips.length && !search)) return null;
  const preferences = search?.unmatchedText?.trim();
  const hasDetailedFilters = chips.some(({ key }) => key !== "vehicleType");

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>How we searched</Text>
      {chips.length ? (
        <View style={styles.chips}>
          {chips.map(({ key, text }) => <Text key={key} style={styles.chip}>{text}</Text>)}
        </View>
      ) : null}
      {preferences ? <Text style={styles.count}>Ranked by preferences such as {preferences}.</Text> : null}
      {search && (!preferences || hasDetailedFilters) ? (
        <Text accessibilityLiveRegion="polite" style={styles.count}>
          {`${search.exactTotal} exact ${search.exactTotal === 1 ? "match" : "matches"}${preferences ? " for the filters" : ""}`}
          {search.partialTotal ? ` · ${search.partialTotal} close ${search.partialTotal === 1 ? "match" : "matches"}` : ""}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 12, marginBottom: 12, gap: 8, backgroundColor: Market.surface, borderRadius: 12, borderWidth: 1, borderColor: Market.line },
  title: { fontSize: 14, fontWeight: "800", color: Market.ink },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, color: Market.forest, backgroundColor: Market.light, fontSize: 13, fontWeight: "600" },
  count: { fontSize: 13, color: Market.muted },
});
