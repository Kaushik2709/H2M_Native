import { useCallback, useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { useLocalSearchParams } from "expo-router";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { WriteReviewModal } from "@/components/vehicle/VehicleActionModals";
import { useAuth } from "@/contexts/AuthContext";
import { requestRoute } from "@/services/route-request";

type Purchase = { id: string; title: string; transactionId?: string | null; hasReview?: boolean };
export default function OwnerReviewsScreen() {
  const { vehicleId } = useLocalSearchParams<{ vehicleId?: string }>();
  const [query, setQuery] = useState("");
  const { isAuthenticated, user } = useAuth();
  const [rows, setRows] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Purchase>();
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const result = await requestRoute<{ items: Purchase[] }>({ path: "/api/reviews/sold-vehicles?limit=50" });
    if (result.success) setRows(result.data?.items || []);
    else setError(result.error || "Could not load purchases.");
    setLoading(false);
  }, []);
  useEffect(() => { if (isAuthenticated) void load(); }, [isAuthenticated, user?.id, load]);
  const eligible = rows.filter((row) => (!vehicleId || row.id === vehicleId) && row.title.toLowerCase().includes(query.trim().toLowerCase()));
  if (!isAuthenticated) return <AuthPromptCard title="Review a purchase" subtitle="Sign in to see the vehicles you can review." />;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", padding: 16, gap: 12 }}>
      <Text className="text-2xl font-bold text-slate-950" accessibilityRole="header">Review a purchase</Text>
      {!vehicleId && rows.length ? <Input label="Find a vehicle to review" value={query} onChangeText={setQuery} /> : null}
      {loading ? <Text>Loading eligible purchases…</Text> : null}
      {error ? <><Text accessibilityRole="alert" className="text-red-800">{error}</Text><Button title="Retry" variant="secondary" onPress={() => void load()} /></> : null}
      {!loading && !error && !rows.length ? <Text>You have no purchases eligible for review yet.</Text> : null}
      {!loading && !error && rows.length > 0 && !eligible.length ? <Text>No eligible vehicles match.</Text> : null}
      {eligible.map((row) => <View key={row.transactionId || row.id} className="gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <Text className="font-bold text-slate-950">{row.title}</Text>
        {row.hasReview ? <Text>Review submitted</Text> : <Button title="Write review" variant="secondary" onPress={() => setSelected(row)} />}
      </View>)}
      {selected ? <WriteReviewModal visible vehicleId={selected.id} transactionId={selected.transactionId || undefined} onClose={() => setSelected(undefined)} onSubmitted={() => void load()} /> : null}
    </ScrollView>
  );
}
