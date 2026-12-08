import { Redirect, useLocalSearchParams } from "expo-router";

export default function WhatsAppRedirect() {
  const { text } = useLocalSearchParams<{ text?: string }>();
  return <Redirect href={{ pathname: "/chat", params: typeof text === "string" ? { text } : {} }} />;
}
