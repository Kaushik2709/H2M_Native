import { Redirect, useLocalSearchParams } from "expo-router";
export default function DealerDashboardEntry() {
  const { fix } = useLocalSearchParams<{ fix?: string }>();
  return <Redirect href={{ pathname: "/dealer", params: fix ? { fix } : {} }} />;
}
