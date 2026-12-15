import { Stack, useLocalSearchParams } from "expo-router";
import { ExpertReviewForm } from "@/components/admin/ExpertReviewForm";
import { ProtectedWorkflow } from "@/components/seller/ProtectedWorkflow";

export default function ExpertReviewEntry() {
  const { vehicleId } = useLocalSearchParams<{ vehicleId?: string }>();
  return <ProtectedWorkflow next={vehicleId ? `/admin/expert-review?vehicleId=${encodeURIComponent(vehicleId)}` : "/admin/expert-review"} roles={["admin"]}>
    <Stack.Screen options={{ title: "Vehicle assessment" }} />
    <ExpertReviewForm vehicleId={vehicleId} />
  </ProtectedWorkflow>;
}
