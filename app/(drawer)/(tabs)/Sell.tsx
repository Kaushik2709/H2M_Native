import { useState } from "react";
import { openChatEntry } from "@/utils/chat-entry";
import { ImageBackground, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { FormHeading } from "@/components/ui/WorkflowForm";
import { FadeInSlide } from "@/components/motion/MotionPrimitives";
import { SmartListingForm } from "@/components/seller/SmartListingForm";

export default function SellScreen() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [formOwner, setFormOwner] = useState<string>();
  const eligible = !isLoading && Boolean(user && ["dealer", "p2p_seller", "admin"].includes(user.userType));

  const startListing = () => openChatEntry(router.push, "sell");

  if (eligible && formOwner === user?.id) {
    return <SmartListingForm key={formOwner} dealer={user?.userType === "dealer"} onBack={() => setFormOwner(undefined)} />;
  }

  return <ScrollView className="flex-1 bg-market-canvas">
    <ImageBackground source={require("@/assets/images/marketplace-hero.webp")} resizeMode="cover">
      <View className="bg-[#10291F]/85 px-5 py-10">
        <FadeInSlide index={0} style={{ width: "100%", maxWidth: 850, alignSelf: "center", gap: 14 }}>
          <Text className="text-base font-extrabold text-white">Hand2Mart</Text>
          <Text accessibilityRole="header" className="max-w-lg text-4xl font-black text-white">Sell your vehicle</Text>
          <Text className="max-w-md text-base text-green-50">Tell the seller assistant about your car or bike. List it with no listing fee.</Text>
          <View className="flex-row flex-wrap gap-2">
            <Button title="Start listing" leftIcon="chatbubble-ellipses-outline" onPress={() => void startListing()} />
            <Button title="See the catalog" variant="secondary" onPress={() => router.push("/vehicles")} />
          </View>
          {eligible ? <View className="self-start">
            <Button title="Or use the dealer form" variant="secondary" onPress={() => setFormOwner(user?.id)} />
          </View> : null}
        </FadeInSlide>
      </View>
    </ImageBackground>
    <View className="w-full max-w-[890px] self-center gap-6 p-5 pb-12">
      <FadeInSlide index={1} style={{ gap: 12 }}>
        <FormHeading>Seller assistant preview</FormHeading>
        <Text className="self-end rounded-xl bg-[#DDEFE4] p-3 text-market-ink">I want to sell my 2020 Hyundai i20.</Text>
        <Text className="self-start rounded-xl bg-white p-3 text-market-ink">What trim is it? I’ll look up the factory specifications so you can confirm the details.</Text>
        <View aria-hidden className="rounded-xl border border-market-line bg-white p-3">
          <Text className="text-market-muted">Type a message…</Text>
        </View>
      </FadeInSlide>
      <View className="gap-2 border-t border-market-line pt-4">
        <FormHeading>How it works</FormHeading>
        <Text className="text-market-ink">Share the year, make, model and trim, then confirm the specifications.</Text>
        <Text className="text-market-ink">Add the condition, kilometres, city, photos, asking price and a private registration certificate.</Text>
        <Text className="text-market-ink">Confirm your private draft and submit it for review. Approved listings appear in the catalog.</Text>
      </View>
    </View>
  </ScrollView>;
}
