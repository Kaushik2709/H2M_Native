import { useState } from "react";
import { Linking, ScrollView, Text, TextInput, View } from "react-native";
import { Button } from "@/components/ui/Button";

const questions = [
  { question: "How do I find a car or bike?", answer: "Open Cars or Bikes. Search by model or describe what you want, then use filters to narrow the results." },
  { question: "How do I contact a seller?", answer: "Open a vehicle listing and choose Message seller. You can find that conversation again in Messages." },
  { question: "Where can I manage a reservation or test drive?", answer: "Open Bookings to see reservations, test drives and offers, including the actions available for each one." },
  { question: "How do I check my identity verification?", answer: "Open Profile to view the status of your verification. Dealers can also find dealership document submission in Tools." },
  { question: "How do I list a vehicle?", answer: "Open Sell, add the vehicle information and photos, and follow the steps to submit the listing for review." },
];

export default function HelpScreen() {
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const term = query.trim().toLowerCase();
  const matches = questions.filter(({ question, answer }) => `${question} ${answer}`.toLowerCase().includes(term));
  const open = async (url: string) => {
    setError("");
    try { await Linking.openURL(url); } catch { setError("Your device could not open this link."); }
  };
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", padding: 16, gap: 12 }}>
      <Text accessibilityRole="header" className="text-2xl font-bold text-slate-950">Help and support</Text>
      <TextInput accessibilityLabel="Search frequently asked questions" placeholder="Search help" value={query} onChangeText={setQuery} className="rounded-xl border border-slate-200 bg-white p-3" />
      {matches.map(({ question, answer }) => <View key={question} className="gap-1 rounded-2xl border border-slate-200 bg-white p-4">
        <Text className="font-bold text-slate-950">{question}</Text><Text className="text-slate-700">{answer}</Text>
      </View>)}
      {!matches.length ? <Text>No matching questions.</Text> : null}
      <View className="gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <Button title="Email Hand2Mart support" variant="secondary" onPress={() => void open("mailto:support@hand2mart.com")} />
        <Button title="Terms of service" variant="ghost" onPress={() => void open("https://hand2mart.me/terms")} />
        <Button title="Privacy policy" variant="ghost" onPress={() => void open("https://hand2mart.me/privacy")} />
        {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      </View>
    </ScrollView>
  );
}
