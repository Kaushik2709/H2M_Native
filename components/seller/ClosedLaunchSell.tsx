import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FadeInSlide, ShimmerBlock } from "@/components/motion/MotionPrimitives";
import { WAITLIST_CTA, waitlistJoinedText } from "@/lib/closed-launch";
import { useWaitlist } from "@/hooks/useWaitlist";
import { Market } from "@/constants/marketplace";

export function ClosedLaunchSell() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const { status, joining, join, error } = useWaitlist();
  const search = () => router.push({ pathname: "/Cars", params: { search: query.trim() } });
  return (
    <ScrollView className="bg-market-canvas" keyboardShouldPersistTaps="handled">
      <FadeInSlide style={{ width: "100%", maxWidth: 680, alignSelf: "center" }}>
        <View style={{ backgroundColor: "white", paddingHorizontal: 16, paddingVertical: 65, gap: 20 }}>
          <Text
            style={{
              fontFamily: "Inter_600SemiBold",
              letterSpacing: 2.4,
              fontSize: 12,
              color: Market.primaryStrong,
            }}
          >
            CLOSED LAUNCH
          </Text>
          <Text
            accessibilityRole="header"
            style={{
              fontFamily: "InterTight_600SemiBold",
              fontSize: 39,
              letterSpacing: -1.87,
              color: Market.ink,
            }}
          >
            Selling opens soon
          </Text>
          <Text style={{ fontFamily: "Inter_400Regular", fontSize: 18, lineHeight: 31, color: Market.muted }}>
            Hand2Mart is in a closed launch: for now, only partner dealers list cars. Join the waitlist and
            we&apos;ll email you when selling opens to everyone. Meanwhile, browse verified cars or describe
            the car you want.
          </Text>
          {status?.onList ? (
            <Text accessibilityLiveRegion="polite" className="text-green-800 font-semibold">
              ✓ {waitlistJoinedText(status.email)}
            </Text>
          ) : status || error ? (
            <Button title={WAITLIST_CTA} loading={joining} onPress={join} />
          ) : (
            <ShimmerBlock height={48} borderRadius={24} />
          )}
          {!!error && (
            <Text accessibilityRole="alert" className="text-amber-900">
              {error}
            </Text>
          )}
          <Text className="text-market-muted leading-6">
            Run a dealership?{" "}
            <Text
              accessibilityRole="link"
              className="font-semibold text-market-primary-strong"
              onPress={() =>
                router.push({ pathname: "/Help", params: { view: "contact", topic: "dealer_partnership" } })
              }
            >
              Talk to us about becoming a partner dealer
            </Text>
          </Text>
        </View>
        <View className="px-4 py-10 gap-3">
          <Input
            label="Describe the car you want"
            placeholder="e.g. Petrol SUV under 10 lakh in Kolkata"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={search}
          />
          <Button title="Search" leftIcon="search-outline" onPress={search} />
        </View>
      </FadeInSlide>
    </ScrollView>
  );
}
