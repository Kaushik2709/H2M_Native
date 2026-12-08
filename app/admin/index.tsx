import { Stack, useLocalSearchParams } from "expo-router";
import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import { ProtectedWorkflow } from "@/components/seller/ProtectedWorkflow";

export default function AdminEntry() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  return <ProtectedWorkflow next={tab ? `/admin?tab=${encodeURIComponent(tab)}` : "/admin"} roles={["admin"]}>
    <Stack.Screen options={{ title: "Hand2Mart Admin" }} />
    <AdminWorkspace />
  </ProtectedWorkflow>;
}
