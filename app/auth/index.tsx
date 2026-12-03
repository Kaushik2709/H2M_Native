import { Redirect, useLocalSearchParams } from "expo-router";

export default function AuthEntry() {
  const { error } = useLocalSearchParams<{ error?: string }>();

  if (typeof error === "string" && error) {
    return <Redirect href={{ pathname: "/auth/callback", params: { error } }} />;
  }
  return <Redirect href="/(drawer)/(tabs)/Profile" />;
}
