import { ScrollView, Text, View } from "react-native";
import { openChatEntry } from "@/utils/chat-entry";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";

const agents = [
  { title: "Buyer agent", detail: "Describe what you need and find vehicles that fit your budget and location.",
    prompt: "buy" },
  { title: "Seller agent", detail: "Describe your vehicle, review the matched specifications, and prepare your listing.",
    prompt: "sell" },
  { title: "Deal mediator", detail: "Get help with the next step in a conversation, including connecting with a dealership.",
    prompt: "hi" },
];

export default function Agents() {
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, width: "100%", maxWidth: 760, alignSelf: "center" }}>
      <Text accessibilityRole="header" className="text-2xl font-bold">Meet the Hand2Mart agents</Text>
      {agents.map(({ title, detail, prompt }) => (
        <View key={title} className="bg-white border border-slate-200 rounded-2xl gap-2 p-4">
          <Text className="text-lg font-bold">{title}</Text>
          <Text>{detail}</Text>
          <Button title={`Talk to the ${title.toLowerCase()}`} variant="secondary"
            onPress={() => void openChatEntry(router.push, prompt)} />
        </View>
      ))}
      <Button title="Join the agent network" onPress={() => router.push("/agents/join")} />
    </ScrollView>
  );
}
