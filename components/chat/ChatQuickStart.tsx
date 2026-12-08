import { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { requestRoute } from "@/services/route-request";

const filters = [
  { label: "Budget", choices: ["Under ₹5 L", "₹5–8 L", "₹8–12 L", "₹12 L+"] },
  { label: "Body type", choices: ["Hatchback", "Sedan", "SUV", "MUV"] },
  { label: "Fuel", choices: ["Petrol", "Diesel", "CNG", "Electric"] },
  { label: "Gearbox", choices: ["Manual", "Automatic"] },
];
const budgetText = ["under 5 lakh", "between 5 and 8 lakh", "between 8 and 12 lakh", "above 12 lakh"];
type Waitlist = { onList: boolean; email: string | null };

export function ChatWaitlist({ disabled = false }: { disabled?: boolean }) {
  const [waitlist, setWaitlist] = useState<Waitlist>();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void requestRoute<Waitlist>({ path: "/api/waitlist/me" }).then((result) => {
      if (active && result.success) setWaitlist(result.data);
    });
    return () => { active = false; };
  }, []);

  const joinWaitlist = async () => {
    setJoining(true);
    setError("");
    const result = await requestRoute<Waitlist>({ path: "/api/waitlist/me", method: "POST" });
    if (result.success) setWaitlist(result.data);
    else setError(result.error || "Could not join the waitlist.");
    setJoining(false);
  };

  return (
    <View className="gap-2">
      <Button title={waitlist?.onList ? "On the selling waitlist" : "Join the selling waitlist"} size="sm" variant="secondary"
        loading={joining} disabled={disabled || waitlist?.onList} onPress={() => void joinWaitlist()} />
      {waitlist?.onList ? <Text className="text-sm text-market-muted">We’ll email {waitlist.email || "you"} when selling opens.</Text> : null}
      {error ? <Text accessibilityRole="alert" className="text-sm text-red-800">{error}</Text> : null}
    </View>
  );
}

export function ChatQuickStart({ disabled, onSend }: {
  disabled: boolean; onSend: (text: string) => void;
}) {
  const [buying, setBuying] = useState(false);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [city, setCity] = useState("");

  const search = () => {
    const description = [choices.Fuel?.toLowerCase(), choices.Gearbox?.toLowerCase(), choices["Body type"] || "car"].filter(Boolean).join(" ");
    const budget = budgetText[filters[0].choices.indexOf(choices.Budget)];
    const article = /^(?:[aeiou]|[SM]UV\b)/i.test(description) ? "an" : "a";
    onSend([`Show me ${article} ${description}`, budget, city.trim() ? `in ${city.trim()}` : ""].filter(Boolean).join(" "));
  };

  return (
    <View className="rounded-2xl bg-white border border-market-line p-4 gap-3">
      <Text accessibilityRole="header" className="text-lg font-bold text-market-ink">How can I help?</Text>
      <View className="flex-row flex-wrap gap-2">
        <Button title="Buy a car" size="sm" leftIcon="search-outline" variant={buying ? "primary" : "secondary"}
          accessibilityState={{ expanded: buying }} disabled={disabled} onPress={() => setBuying(!buying)} />
        <Button title="List my 2020 i20" size="sm" variant="secondary" disabled={disabled}
          onPress={() => onSend("I want to sell my 2020 Hyundai i20 Asta, 42,000 km, ₹6.5 lakh, in Pune.")} />
      </View>
      {buying ? filters.map(({ label, choices: options }) => (
        <View key={label} className="gap-1">
          <Text className="text-sm font-semibold text-market-ink">{label}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
            {options.map((option) => <Button key={option} title={option} size="sm" disabled={disabled}
              variant={choices[label] === option ? "primary" : "secondary"}
              accessibilityState={{ selected: choices[label] === option }}
              onPress={() => setChoices((old) => ({ ...old, [label]: old[label] === option ? "" : option }))} />)}
          </ScrollView>
        </View>
      )) : null}
      {buying ? (
        <View className="gap-2">
          <TextInput accessibilityLabel="Search city" placeholder="City (optional)" value={city} onChangeText={setCity} maxLength={80}
            className="rounded-xl border border-market-line p-3 text-market-ink" placeholderTextColor="#52645B" />
          <Button title="Find cars" size="sm" disabled={disabled || (!Object.values(choices).some(Boolean) && !city.trim())} onPress={search} />
        </View>
      ) : null}
    </View>
  );
}
