import { useState } from "react";
import { Linking, Text, View } from "react-native";
import * as Location from "expo-location";
import { Button } from "@/components/ui/Button";
import type { DealerSummary } from "@/types";

function toRadians(degrees: number) {
  return degrees * Math.PI / 180;
}

function distanceBetween(start: { latitude: number; longitude: number }, end: { latitude: number; longitude: number }) {
  const arc = Math.sin(toRadians(end.latitude - start.latitude) / 2) ** 2 +
    Math.cos(toRadians(start.latitude)) * Math.cos(toRadians(end.latitude)) *
    Math.sin(toRadians(end.longitude - start.longitude) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, arc)));
}

export function VehicleDealerDistance({ dealer, onViewDealer }: { dealer: DealerSummary; onViewDealer: () => void }) {
  const [distance, setDistance] = useState<number>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const location = dealer.location;
  const pin = location && typeof location === "object" &&
    typeof location.latitude === "number" && Math.abs(location.latitude) <= 90 &&
    typeof location.longitude === "number" && Math.abs(location.longitude) <= 180
    ? { latitude: location.latitude, longitude: location.longitude } : undefined;
  const address = dealer.address || (typeof location === "string" ? location : location?.label);
  const destination = pin ? `${pin.latitude},${pin.longitude}` : address;

  const showDistance = async () => {
    if (!pin || loading) return;
    setLoading(true);
    setError("");
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError("Allow location access to see your distance from this showroom.");
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setDistance(distanceBetween(coords, pin));
    } catch {
      setError("Your location is unavailable. You can still open directions.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View className="bg-white mx-4 mt-4 rounded-2xl p-4 gap-3 border border-slate-100">
      <Text accessibilityRole="header" className="text-lg font-bold text-slate-900">{pin ? "Distance from you" : "Dealership"}</Text>
      <View>
        <Text className="font-semibold text-slate-900">{dealer.dealershipName}</Text>
        {address ? <Text className="text-sm text-slate-600">{address}</Text> : null}
      </View>
      {pin ? (
        distance === undefined ? <Text className="text-sm text-slate-600">Your location stays on this device.</Text>
          : <Text accessibilityLiveRegion="polite" className="font-bold text-slate-900">
              {distance < 1 ? `${Math.round(distance * 1000)} m` : `${distance.toFixed(1)} km`} away in a straight line
            </Text>
      ) : null}
      <View className="flex-row flex-wrap gap-2">
        <Button title="View dealership" variant="secondary" size="sm" onPress={onViewDealer} />
        {pin && distance === undefined ? <Button title="Show distance from my location" variant="secondary" size="sm"
          loading={loading} onPress={() => void showDistance()} /> : null}
        {destination ? <Button title="Directions" variant="ghost" size="sm" onPress={() => {
          void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`)
            .catch(() => setError("Directions could not be opened."));
        }} /> : null}
      </View>
      {error ? <Text accessibilityRole="alert" className="text-sm text-rose-700">{error}</Text> : null}
    </View>
  );
}
