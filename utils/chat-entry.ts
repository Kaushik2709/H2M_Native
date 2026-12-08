import { randomUUID } from "expo-crypto";
import { Linking } from "react-native";
import type { Href } from "expo-router";

export function chatEntry(text: string, listing?: string) {
  return { pathname: "/chat", params: { text, listing, entry: randomUUID() } } satisfies Href;
}

export async function openChatEntry(navigate: (href: Href) => void, text: string, listing?: string) {
  const number = (process.env.EXPO_PUBLIC_WHATSAPP_NUMBER || "").replace(/\D/g, "");
  if (!listing && process.env.EXPO_PUBLIC_WHATSAPP_LIVE === "true" && number.length >= 10) {
    try {
      await Linking.openURL(`https://wa.me/${number}?text=${encodeURIComponent(text)}`);
      return;
    } catch {
      // In-app chat is available when the external link cannot be opened.
    }
  }
  navigate(chatEntry(text, listing));
}
