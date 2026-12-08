import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { ListingPhoto } from "@/components/ui/ListingPhoto";
import type { ChatListingCard } from "@/types";
import { formatCompactINR } from "@/utils/formatters";

export function ChatListingCards({ cards, disabled, onInterested }: {
  cards: ChatListingCard[]; disabled: boolean; onInterested: (card: ChatListingCard) => void;
}) {
  const router = useRouter();
  const unique = [...new Map(cards.filter((card) => card?.id && card.title).map((card) => [card.id, card])).values()];
  if (!unique.length) return null;
  return (
    <View className="self-stretch gap-2">
      <Text className="text-sm font-bold text-market-ink">
        {unique.length} {unique.some((card) => card.match === "partial") ? "closest " : ""}{unique.length === 1 ? "match" : "matches"}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
        {unique.map((card) => (
          <View key={card.id} className="rounded-2xl border border-market-line bg-white overflow-hidden" style={{ width: 226 }}>
            <ListingPhoto uri={card.image} label={card.title} style={{ height: 123 }} />
            <View className="p-3 gap-2">
              <Text className="font-bold text-market-ink">{card.title}</Text>
              <Text className="font-semibold text-market-green">{card.price ? formatCompactINR(card.price) : "Price on request"}</Text>
              <Text className="text-xs text-market-muted">{[card.year, card.kilometersDriven != null ? `${card.kilometersDriven.toLocaleString("en-IN")} km` : null, card.fuelType, card.transmission, card.city, card.dealershipName].filter(Boolean).join(" · ")}</Text>
              {card.note ? <Text className="text-xs text-market-muted">{card.note}</Text> : null}
              <Button title="View vehicle" variant="secondary" size="sm" onPress={() => router.push({ pathname: "/vehicles/[id]", params: { id: card.id } })} />
              {!card.own ? <Button title="I’m interested" size="sm" disabled={disabled} onPress={() => onInterested(card)} /> : null}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
