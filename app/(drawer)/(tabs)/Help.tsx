import { useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { policyUrl } from "@/services/policy.service";

const faqs = [
  { title: "Getting started", questions: [
    ["How do I sign in?", "Open Profile. Buyers can use Google, and dealership staff can use their business email and password."],
    ["Where can I find my conversations?", "Open Chat. History contains assistant conversations, and Inbox contains direct messages."],
  ] },
  { title: "Buying and viewing", questions: [
    ["How do I find a car or bike?", "Open Cars or Bikes. Search by model or describe what you want, then use filters to narrow the results."],
    ["How do I contact a seller?", "Open a listing and choose Message seller. Keep using Inbox to manage that conversation."],
    ["Can I see the vehicle before buying?", "Open the listing and choose Test Drive if the seller offers it. Where an independent inspection is offered, select a provider and time before requesting it."],
    ["Where do I manage orders or reservations?", "Open Bookings to see reservations, test drives and offers. Open the relevant item to see the actions available for its status."],
  ] },
  { title: "Selling", questions: [
    ["How do I list a vehicle?", "Open Sell and enter the vehicle details, price and photos. Save a draft or submit it for review when the required details are ready."],
    ["How do I fix a listing sent back for changes?", "Open Profile, select the listing, read the rejection reason, and edit and resubmit it."],
  ] },
  { title: "Auctions", questions: [
    ["How do I bid?", "Open a live lot and enter a bid that meets the displayed minimum. Check the bid amount before confirming."],
    ["Where do I find auctions I follow or win?", "Open Auctions and choose Watching or Won."],
  ] },
  { title: "Verification and trust", questions: [
    ["Where do I verify my identity?", "Open Profile to check your status and submit documents. Dealers can submit dealership documents from Tools."],
    ["How do I report a problem or suspicious listing?", "Use Contact support and include the listing URL or transaction reference. Leave sensitive documents and passwords out of the message."],
  ] },
] as const;

const supportEmail = "support@hand2mart.com";
const supportNumber = process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP_NUMBER?.replace(/\D/g, "");

export default function HelpScreen() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const term = query.trim().toLowerCase();

  const open = async (url: string) => {
    setError("");
    try { await Linking.openURL(url); } catch { setError("Your device could not open this link."); }
  };

  const contact = () => {
    if (!form.name.trim() || !/^\S+@\S+\.\S+$/.test(form.email.trim()) || !form.subject.trim() || !form.message.trim()) {
      setError("Enter your name, email, subject, and message.");
      return;
    }
    const body = `${form.message.trim()}\n\n${form.name.trim()}\n${form.email.trim()}`;
    void open(`mailto:${supportEmail}?subject=${encodeURIComponent(form.subject.trim())}&body=${encodeURIComponent(body)}`);
  };

  const isContact = view === "contact";
  const matches = faqs.map(({ title, questions }) => ({
    title, questions: questions.filter(([question, answer]) => `${title} ${question} ${answer}`.toLowerCase().includes(term)),
  })).filter(({ questions }) => questions.length);

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", padding: 16, gap: 12 }}>
      <Text accessibilityRole="header" className="text-2xl font-bold text-slate-950">{isContact ? "Contact support" : "Help and frequently asked questions"}</Text>
      {isContact ? <>
        <Text>Fill in the details to open a draft in your email app.</Text>
        {(["name", "email", "subject", "message"] as const).map((key) => (
          <Input key={key} label={key[0].toUpperCase() + key.slice(1)} value={form[key]}
            keyboardType={key === "email" ? "email-address" : "default"} multiline={key === "message"}
            onChangeText={(value) => setForm((current) => ({ ...current, [key]: value }))} />
        ))}
        <Button title="Open email draft" onPress={contact} />
        <Button title="Back to help" variant="ghost" onPress={() => { setError(""); router.setParams({ view: undefined }); }} />
      </> : <>
        <Input label="Search help" value={query} onChangeText={setQuery} />
        {matches.map(({ title, questions }) => (
          <View key={title} className="gap-2 rounded-2xl border border-slate-200 bg-white p-4">
            <Text accessibilityRole="header" className="font-bold text-slate-950">{title}</Text>
            {questions.map(([question, answer]) => <View key={question} className="border-t border-slate-100">
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === question }}
                onPress={() => setExpanded(expanded === question ? "" : question)} className="py-3">
                <Text className="font-semibold text-slate-950">{question}</Text>
              </Pressable>
              {expanded === question ? <Text className="pb-2 text-slate-700">{answer}</Text> : null}
            </View>)}
          </View>
        ))}
        {!matches.length ? <Text>No matching questions.</Text> : null}
        <Button title="Contact support or report an issue" onPress={() => { setError(""); router.setParams({ view: "contact" }); }} />
      </>}
      <View className="gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <Button title="Email Hand2Mart support" variant="secondary" onPress={() => void open(`mailto:${supportEmail}`)} />
        {supportNumber && supportNumber.length >= 10 ? <Button title="WhatsApp support" variant="secondary" onPress={() => void open(`https://wa.me/${supportNumber}`)} /> : null}
        <Button title="Terms of service" variant="ghost" onPress={() => void open(policyUrl("terms"))} />
        <Button title="Privacy policy" variant="ghost" onPress={() => void open(policyUrl("privacy"))} />
        <Button title="Dealer terms" variant="ghost" onPress={() => void open(policyUrl("dealer_terms"))} />
        {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      </View>
    </ScrollView>
  );
}
