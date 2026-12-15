import { useState } from "react";
import { Text, View } from "react-native";
import { Picker } from "@react-native-picker/picker";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { requestRoute } from "@/services/route-request";
import {
  defaultTopic,
  isSupportTopic,
  SUPPORT_TOPICS,
  validateContact,
  supportError,
  type ContactErrors,
} from "@/lib/support";
export function ContactForm({ topic }: { topic?: string }) {
  const { user } = useAuth();
  const initial = {
    name: [user?.firstName, user?.lastName].filter(Boolean).join(" "),
    email: user?.email || "",
    phone: "",
    topic: isSupportTopic(topic) ? topic : defaultTopic(user),
    message: "",
  };
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    const validation = validateContact(form);
    setErrors(validation);
    setError("");
    if (Object.keys(validation).length || busy) return;
    setBusy(true);
    const result = await requestRoute<{ reference: string }>(
      {
        path: "/api/support/inquiries",
        method: "POST",
        body: { ...form, source_page: "/contact", website: "" },
      },
      !!user,
    );
    setBusy(false);
    if (result.success && result.data?.reference) setReference(result.data.reference);
    else if (result.code === "invalid_field" && result.field && Object.hasOwn(form, result.field))
      setErrors({ [result.field]: supportError(result) });
    else setError(supportError(result));
  }
  if (reference)
    return (
      <View className="gap-3">
        <Text className="text-green-800 font-bold text-lg">✓ We&apos;ve got your message</Text>
        <Text selectable>
          Your reference is <Text className="font-bold">{reference}</Text>
        </Text>
        <Text>We reply within one working day.</Text>
        <Button
          title="Send another message"
          variant="outline"
          onPress={() => {
            setReference("");
            setForm(initial);
          }}
        />
      </View>
    );
  return (
    <>
      {(["name", "email", "phone", "topic", "message"] as const).map((key) => (
        <View key={key}>
          {key === "topic" ? (
            <>
              <Text className="font-semibold">Topic</Text>
              <Picker
                accessibilityLabel="Topic"
                enabled={!busy}
                selectedValue={form.topic}
                onValueChange={(topic) => setForm({ ...form, topic })}
              >
                <Picker.Item label="Choose a topic" value="" />
                {SUPPORT_TOPICS.map((t) => (
                  <Picker.Item key={t.value} {...t} />
                ))}
              </Picker>
            </>
          ) : (
            <Input
              editable={!busy}
              label={key === "phone" ? "Phone (optional)" : key[0].toUpperCase() + key.slice(1)}
              value={form[key]}
              onChangeText={(value) => setForm({ ...form, [key]: value })}
              keyboardType={key === "email" ? "email-address" : key === "phone" ? "phone-pad" : "default"}
              autoCapitalize={key === "email" ? "none" : "sentences"}
              multiline={key === "message"}
              style={key === "message" ? { minHeight: 108, maxHeight: 180, textAlignVertical: "top", paddingVertical: 12 } : undefined}
              maxLength={key === "message" ? 4000 : undefined}
            />
          )}
          {errors[key] && (
            <Text accessibilityRole="alert" className="text-red-800">
              {errors[key]}
            </Text>
          )}
        </View>
      ))}
      <Text className="text-right text-market-muted">{form.message.length}/4000</Text>
      {!!error && (
        <Text accessibilityRole="alert" className="bg-amber-50 text-amber-900 p-3">
          {error}
        </Text>
      )}
      <Button title="Send message" loading={busy} onPress={submit} />
    </>
  );
}
