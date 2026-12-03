import { useState } from "react";
import { Linking, ScrollView, Text, TextInput } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { requestRoute } from "@/services/route-request";

export default function AgentNetworkScreen() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", phone: "", city: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const submit = async () => {
    const name = form.name.trim();
    const phone = form.phone.trim();
    const city = form.city.trim();
    if (!name || !city || phone.replace(/\D/g, "").length < 10) {
      setError("Enter your name, city and WhatsApp number.");
      return;
    }
    setError("");
    setBusy(true);
    const result = await requestRoute({ path: "/api/leads/agents", method: "POST", body: { name, phone, city } }, false);
    setBusy(false);
    if (result.success) setSubmitted(true);
    else setError(result.error || "Could not submit your interest.");
  };
  const continueOnboarding = async () => {
    const text = "I want to join the Hand2Mart agent network. What are the next steps?";
    const number = process.env.EXPO_PUBLIC_AGENT_WHATSAPP_NUMBER?.replace(/\D/g, "");
    if (number) {
      try {
        await Linking.openURL(`https://wa.me/${number}?text=${encodeURIComponent(text)}`);
        return;
      } catch { setError("Could not open WhatsApp. Continue in the Assistant instead."); }
    }
    router.push({ pathname: "/Assistant", params: { prefill: text } });
  };
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12, maxWidth: 620, width: "100%", alignSelf: "center" }}>
      <Text accessibilityRole="header" className="text-2xl font-bold text-slate-950">Join the agent network</Text>
      {submitted ? <Text>Your interest has been registered. Continue onboarding to learn the next steps.</Text> : <>
        <Text>Register your interest in helping buyers and sellers on Hand2Mart.</Text>
        {(["name", "phone", "city"] as const).map((key) => {
          const label = key === "name" ? "Your name" : key === "phone" ? "WhatsApp number" : "City";
          return <TextInput key={key} accessibilityLabel={label} placeholder={label} value={form[key]} onChangeText={(value) => setForm((current) => ({ ...current, [key]: value }))} keyboardType={key === "phone" ? "phone-pad" : "default"} className="rounded-xl border border-slate-200 bg-white p-3" />;
        })}
      </>}
      {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      {submitted ? <Button title="Continue onboarding" onPress={() => void continueOnboarding()} /> : <Button title="Register interest" loading={busy} onPress={() => void submit()} />}
    </ScrollView>
  );
}
