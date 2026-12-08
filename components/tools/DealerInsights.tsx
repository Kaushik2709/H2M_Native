import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { kycService } from "@/services/kyc.service";
import { requestRoute } from "@/services/route-request";

type Metrics = { totalVehicles?: number; totalTransactions?: number; totalReviews?: number };
type Review = { id: string; title?: string; overallRating?: number; rating?: number; reviewText?: string; comment?: string };

export function DealerInsights() {
  const [metrics, setMetrics] = useState<Metrics>();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setBusy(true);
      setError("");
      const dealer = await kycService.getDealerMe();
      if (!active) return;
      if (!dealer.success || !dealer.data?.id) {
        setError(dealer.error || "No dealership is available for this account.");
        setBusy(false);
        return;
      }
      const id = encodeURIComponent(dealer.data.id);
      const [stats, feedback] = await Promise.all([
        requestRoute<Metrics>({ path: `/api/dealers/${id}/analytics` }),
        requestRoute<Review[]>({ path: `/api/dealers/${id}/reviews` }),
      ]);
      if (!active) return;
      if (stats.success) setMetrics(stats.data);
      if (feedback.success && Array.isArray(feedback.data)) setReviews(feedback.data);
      if (!stats.success || !feedback.success) setError(stats.error || feedback.error || "Some dealership data could not be loaded.");
      setBusy(false);
    };
    void load();
    return () => { active = false; };
  }, [attempt]);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, width: "100%", maxWidth: 800, alignSelf: "center" }}>
      <Text accessibilityRole="header" className="text-xl font-bold">Dealership insights</Text>
      <Button title="Refresh dealership insights" variant="secondary" loading={busy} onPress={() => setAttempt((current) => current + 1)} />
      {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      {metrics ? <View className="bg-white rounded-xl p-4 gap-2">
        <Text>Vehicles · {metrics.totalVehicles ?? "—"}</Text>
        <Text>Transactions · {metrics.totalTransactions ?? "—"}</Text>
        <Text>Reviews · {metrics.totalReviews ?? "—"}</Text>
      </View> : null}
      <Text accessibilityRole="header" className="text-lg font-bold">Customer reviews</Text>
      {!busy && !error && !reviews.length ? <Text>No dealership reviews yet.</Text> : null}
      {reviews.map((review) => <View key={review.id} className="bg-white rounded-xl p-4 gap-1">
        <Text className="font-semibold">{review.title || "Customer review"} · {review.overallRating ?? review.rating ?? "—"}</Text>
        {review.reviewText || review.comment ? <Text>{review.reviewText || review.comment}</Text> : null}
      </View>)}
    </ScrollView>
  );
}
