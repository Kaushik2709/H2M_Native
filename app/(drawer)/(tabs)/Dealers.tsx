import { useEffect, useState } from "react";
import { openChatEntry } from "@/utils/chat-entry";
import { ScrollView, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import VehicleListingCard from "@/components/vehicle/VehicleListingCard";
import { requestRoute } from "@/services/route-request";
import type { Vehicle } from "@/types";

type Dealer = { id: string; dealershipName: string; address?: string; businessAddress?: { city?: string; state?: string }; rating?: number; languages?: string[]; inventoryCount?: number };

function dealerLocation(dealer: Dealer) {
  return dealer.address?.trim() || [dealer.businessAddress?.city, dealer.businessAddress?.state].filter(Boolean).join(", ");
}

export default function DealersScreen() {
  const router = useRouter();
  const { dealerId } = useLocalSearchParams<{ dealerId?: string }>();
  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [dealer, setDealer] = useState<Dealer>();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    if (dealerId) {
      const id = encodeURIComponent(dealerId);
      setDealer(undefined);
      setVehicles([]);
      void Promise.all([
        requestRoute<Dealer>({ path: `/api/dealers/${id}` }, false),
        requestRoute<Vehicle[]>({ path: `/api/dealers/${id}/vehicles?limit=24` }, false),
      ]).then(([profile, stock]) => {
        if (!active) return;
        if (profile.success) setDealer(profile.data);
        if (stock.success) setVehicles(stock.data || []);
        if (!profile.success || !stock.success) setError(profile.error || stock.error || "Could not load the dealership.");
        setLoading(false);
      });
    } else {
      const term = query.trim();
      const timer = setTimeout(() => {
        void requestRoute<Dealer[]>({ path: `/api/dealers?status=verified&limit=50&q=${encodeURIComponent(term)}` }, false).then((result) => {
          if (!active) return;
          setDealers(result.success ? result.data || [] : []);
          if (!result.success) setError(result.error || "Could not load dealerships.");
          setLoading(false);
        });
      }, term ? 250 : 0);
      return () => { active = false; clearTimeout(timer); };
    }
    return () => { active = false; };
  }, [dealerId, query, attempt]);

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 800, padding: 16, alignSelf: "center", gap: 12 }}>
      {dealerId ? <Button title="All dealerships" variant="ghost" onPress={() => router.replace("/Dealers")} /> : null}
      <Text className="text-2xl font-bold text-slate-950" accessibilityRole="header">{dealer?.dealershipName || (dealerId ? "Dealership" : "Verified dealerships")}</Text>
      {!dealerId ? <TextInput accessibilityLabel="Search dealerships" placeholder="Dealership name" value={query} onChangeText={setQuery} className="rounded-xl border border-slate-200 bg-white p-3" /> : null}
      {error ? <View className="gap-2"><Text accessibilityRole="alert" className="text-red-800">{error}</Text><Button title="Retry" variant="secondary" onPress={() => setAttempt((value) => value + 1)} /></View> : null}
      {loading ? <Text accessibilityLiveRegion="polite">Loading dealerships…</Text> : null}
      {!dealerId && !loading ? dealers.map((entry) => (
        <View key={entry.id} className="gap-2 rounded-2xl border border-slate-200 bg-white p-4">
          <Text className="text-lg font-bold text-slate-950">{entry.dealershipName}</Text>
          {dealerLocation(entry) ? <Text className="text-market-muted">{dealerLocation(entry)}</Text> : null}
          {typeof entry.inventoryCount === "number" ? <Text>{entry.inventoryCount} {entry.inventoryCount === 1 ? "listing" : "listings"}</Text> : null}
          <Button title="View dealership" variant="secondary" onPress={() => router.push({ pathname: "/Dealers", params: { dealerId: entry.id } })} />
        </View>
      )) : null}
      {!dealerId && !loading && !error && !dealers.length ? <Text>No dealerships found.</Text> : null}
      {dealer ? (
        <View className="gap-2 rounded-2xl border border-slate-200 bg-white p-4">
          {dealerLocation(dealer) ? <Text className="text-market-muted">{dealerLocation(dealer)}</Text> : null}
          {dealer.rating ? <Text>Rating {Number(dealer.rating).toFixed(1)}</Text> : null}
          {dealer.languages?.length ? <Text>{dealer.languages.join(", ")}</Text> : null}
          <Button title="Ask about this stock" variant="secondary" onPress={() => void openChatEntry(router.push, `I'm looking at ${dealer.dealershipName}. Show me their stock.`)} />
        </View>
      ) : null}
      {dealer && !loading ? <Text accessibilityRole="header" className="text-lg font-bold">Available vehicles</Text> : null}
      {vehicles.map((vehicle) => <VehicleListingCard key={vehicle.id} vehicle={vehicle} />)}
      {dealer && !loading && !error && !vehicles.length ? <Text>No vehicles listed by this dealership.</Text> : null}
    </ScrollView>
  );
}
