import type { VehicleListFilters, VehicleListResult } from "@/types";

const vehicleTerms = /\b(?:cars?|bikes?|motorcycles?|scooters?|vehicles?|suvs?|sedans?|hatchbacks?|crossovers?|pickups?|convertibles?|mopeds?|petrol|diesel|cng|lpg|electric|hybrid|automatic|manual|cvt|amt|dct|gearbox|mileage|odometer|sunroof|moonroof|airbags?|isofix|adas|abs|cruise control|reverse camera|parking sensors?|boot space|legroom|ground clearance|steering wheel|seats?|seaters?|wheelbase|horsepower|alloy wheels?|service history|owners?|rc verified|test drives?|commuting|luggage|off[- ]road|all[- ]wheel drive|suspension|torque|fuel economy|blind.spot|headroom|city driving|highway driving|smooth ride|gaadi|gadi)\b/iu;

const searchWords = (text: string): string[] => text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

export function hasVehicleSearchIntent(
  query: string,
  result: VehicleListResult,
  requested: VehicleListFilters,
): boolean {
  const words = searchWords(query);
  if (!words.length) return false;

  const summary = result.search;
  const understood = summary?.understood ?? result.interpretedFilters ?? result.appliedFilters;
  const explicitFilters = new Map(Object.entries(requested));

  // City and a bare year can be useful on their own, but can also be incidental
  // to questions about weather or events. The selected Cars/Bikes tab is not
  // evidence that the buyer's own words described a vehicle.
  const hasSpecificFilter = Object.entries(understood ?? {}).some(([key, value]) => {
    if (["vehicleType", "city", "minYear", "maxYear", "search", "typedName"].includes(key)) return false;
    if (!value || (Array.isArray(value) && !value.length)) return false;
    if (value !== explicitFilters.get(key)) return true;
    const filterWords = searchWords(String(value));
    return filterWords.length > 0 && filterWords.every((word) => words.includes(word));
  });
  if (hasSpecificFilter) return true;

  if (vehicleTerms.test(query) || /\b(?:safe|reliable|roomy|spacious|comfortable)\b.*\b(?:family|parents|kids|children)\b/iu.test(query)) return true;

  const fullyUnderstood = summary?.unmatchedText === "" && (
    Boolean(understood?.city && (understood.city !== requested.city || searchWords(understood.city).every((word) => words.includes(word)))) ||
    [understood?.minYear, understood?.maxYear].some((year) => year && words.includes(String(year)))
  );
  if (fullyUnderstood) return true;

  // Model names, variants and dealer names can be relevant even when the
  // interpreter leaves them as free text. Use actual catalog identities.
  const phrase = words.join(" ");
  return result.items.some(({ brand, model, variant, dealershipName }) =>
    [brand, model, variant, dealershipName, `${brand} ${model}`].some(
      (name) => name && searchWords(name).join(" ") === phrase,
    ),
  );
}
