import { Ionicons } from "@expo/vector-icons";
import { useWishlist } from "@/contexts/WishlistContext";
import { useToast } from "@/components/ui/ToastBanner";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { ListingPhoto } from "@/components/ui/ListingPhoto";
import type { ChatListingCard } from "@/types";
import { formatCompactINR } from "@/utils/formatters";

export function ChatListingCards({
  cards,
  disabled,
  onInterested,
}: {
  cards: ChatListingCard[];
  disabled: boolean;
  onInterested: (card: ChatListingCard) => void;
}) {
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { showToast } = useToast();
  const router = useRouter();
  const unique = [
    ...new Map(cards.filter((card) => card?.id && card.title).map((card) => [card.id, card])).values(),
  ];
  if (!unique.length) return null;
  return (
    <View className="self-stretch gap-2">
      <Text className="text-sm font-bold text-market-ink">
        {unique.length} {unique.some((card) => card.match === "partial") ? "closest " : ""}
        {unique.length === 1 ? "match" : "matches"}
      </Text>
      <ScrollView
        horizontal
        snapToInterval={290}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 10 }}
      >
        {unique.map((card) => (
          <View
            key={card.id}
            className="rounded-2xl border border-market-line bg-white overflow-hidden"
            style={{ width: 280 }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={"View " + card.title}
              onPress={() => router.push({ pathname: "/vehicles/[id]", params: { id: card.id } })}
            >
              <ListingPhoto uri={card.image} label={card.title} style={{ height: 157.5 }} />
              {card.own || card.match === "exact" ? (
                <Text
                  className={
                    card.own
                      ? "absolute left-3 top-3 bg-market-ink text-white rounded-full px-2 py-1"
                      : "absolute left-3 top-3 bg-green-50 text-green-900 rounded-full px-2 py-1"
                  }
                >
                  {card.own ? "Your listing" : "✓ Matches"}
                </Text>
              ) : null}
            </Pressable>
            {!card.own && (
              <Pressable
                accessibilityLabel={isWishlisted(card.id) ? "Remove from saved" : "Save vehicle"}
                accessibilityRole="button"
                style={{
                  position: "absolute",
                  right: 8,
                  top: 8,
                  backgroundColor: "white",
                  borderRadius: 24,
                  padding: 12,
                }}
                onPress={async () => {
                  const result = await toggleWishlist(card.id);
                  if (!result.ok) showToast("Could not update saved vehicles", result.error, "warning");
                }}
              >
                <Ionicons name={isWishlisted(card.id) ? "heart" : "heart-outline"} size={20} />
              </Pressable>
            )}
            <View className="p-3 gap-2">
              <Text className="font-bold text-market-ink">{card.title}</Text>
              <Text className="font-bold text-market-ink">
                {card.price ? formatCompactINR(card.price) : "Price on request"}
              </Text>
              <Text className="text-xs text-market-muted">
                {[
                  card.year,
                  card.kilometersDriven != null
                    ? `${card.kilometersDriven.toLocaleString("en-IN")} km`
                    : null,
                  card.fuelType,
                  card.transmission,
                  card.city,
                  card.dealershipName,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              {card.note ? <Text className="text-xs text-market-muted">{card.note}</Text> : null}
              <Button
                title="View vehicle"
                variant="secondary"
                size="sm"
                onPress={() => router.push({ pathname: "/vehicles/[id]", params: { id: card.id } })}
              />
              {!card.own ? (
                <Button
                  title="I’m interested"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onPress={() => onInterested(card)}
                />
              ) : null}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
