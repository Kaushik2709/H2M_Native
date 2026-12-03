import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { requestRoute } from "@/services/route-request";
import type { User } from "@/types";

export function AdminSupportSession() {
  const { user, startSupportSession } = useAuth();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<User[]>([]);
  const [chosen, setChosen] = useState<User>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const search = async () => {
    setBusy(true);
    setError("");
    const found = await requestRoute<User[]>({ path: `/api/admin/users?search=${encodeURIComponent(query.trim())}&limit=20` });
    setResults((found.data || []).filter((account) => account.id !== user?.id && account.userType !== "admin"));
    if (!found.success) setError(found.error || "Search failed.");
    setBusy(false);
  };
  const start = async () => {
    if (!chosen || busy) return;
    setBusy(true);
    setError("");
    const result = await startSupportSession(chosen.id);
    setBusy(false);
    if (!result.success) { setError(result.error || "Could not start the support session."); return; }
    setChosen(undefined);
    router.replace("/Profile");
  };
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", padding: 16, gap: 12 }}>
      <Text accessibilityRole="header" className="text-xl font-bold">Support session</Text>
      <TextInput accessibilityLabel="Account name or email" placeholder="Account name or email" value={query} onChangeText={setQuery} className="rounded-xl border border-slate-200 bg-white p-3" />
      <Button title="Search accounts" disabled={!query.trim()} loading={busy && !chosen} onPress={() => void search()} />
      {error && !chosen ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      {results.map((account) => (
        <View key={account.id} className="gap-2 rounded-2xl border border-slate-200 bg-white p-4">
          <Text className="font-bold">{[account.firstName, account.lastName].filter(Boolean).join(" ") || account.email}</Text>
          <Text className="text-slate-600">{account.email} · {account.userType}</Text>
          <Button title="Open support session" variant="secondary" onPress={() => setChosen(account)} />
        </View>
      ))}
      {chosen ? <ConfirmDialog visible title="Start a support session?" description={`You will use the app as ${chosen.email} until you return to the admin account.`} confirmLabel="Start session" loading={busy} onCancel={() => setChosen(undefined)} onConfirm={() => void start()}>
        {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      </ConfirmDialog> : null}
    </ScrollView>
  );
}
