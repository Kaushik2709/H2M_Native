import { Stack, useLocalSearchParams } from "expo-router";
import ProfileScreen from "../(drawer)/(tabs)/Profile";
import { ProtectedWorkflow } from "@/components/seller/ProtectedWorkflow";

export default function DealerWorkspace() {
  const { fix } = useLocalSearchParams<{ fix?: string }>();
  return <ProtectedWorkflow next={fix ? `/dealer?fix=${encodeURIComponent(fix)}` : "/dealer"} roles={["dealer", "admin"]}>
    <Stack.Screen options={{ title: "Dealer workspace" }} />
    <ProfileScreen dealerWorkspace />
  </ProtectedWorkflow>;
}
