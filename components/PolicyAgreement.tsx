import { useEffect, useState } from "react";
import { AppState, Linking, Pressable, Text, View } from "react-native";
import { usePathname } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { acceptPolicies, policyUrl, readPolicies, type Policy } from "@/services/policy.service";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export function PolicyAgreement({ documents, checked, onChange }: {
  documents: Policy[];
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const [linkError, setLinkError] = useState(false);
  return (
    <View className="gap-1.5 py-2">
      {documents.map((document) => (
        <Text key={document.id} accessibilityRole="link" className="text-blue-800 underline py-1"
          onPress={() => void Linking.openURL(policyUrl(document.id)).catch(() => setLinkError(true))}>
          {document.title} · {document.version}
        </Text>
      ))}
      {linkError ? <Text accessibilityRole="alert">Could not open the policy.</Text> : null}
      {documents.length ? <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }}
        onPress={() => onChange(!checked)} className="flex-row items-center gap-2 py-2">
        <Text>{checked ? "☑" : "☐"}</Text>
        <Text className="flex-shrink text-slate-800">I have read and agree to these policies.</Text>
      </Pressable> : null}
    </View>
  );
}

export function PendingPolicyGate() {
  const { user, refreshUser, signOut, isImpersonating } = useAuth();
  const path = usePathname();
  const documents = readPolicies(user?.pendingPolicies);
  const userId = user?.id;
  useEffect(() => {
    if (!userId || isImpersonating) return;
    void refreshUser();
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") void refreshUser(); });
    return () => subscription.remove();
  }, [userId, isImpersonating, refreshUser]);
  if (!documents.length || isImpersonating || path === "/auth/callback") return null;
  const versionKey = documents.map(({ id, version }) => `${id}:${version}`).join(",");
  return <PendingPolicies key={`${user?.id}:${versionKey}`} documents={documents} refresh={refreshUser} signOut={signOut} />;
}

function PendingPolicies({ documents, refresh, signOut }: {
  documents: Policy[];
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    if (busy || !checked) return;
    setBusy(true);
    setError("");
    const result = await acceptPolicies(documents, "prompt");
    if (result.success || result.code === "policy_version_changed") await refresh();
    if (!result.success) setError(result.error || "Could not save your agreement. Try again.");
    setBusy(false);
  };
  return (
    <ConfirmDialog visible title="Review updated policies" description="Read and agree to the current versions to continue."
      confirmLabel="Agree and continue" cancelLabel="Sign out" loading={busy} confirmDisabled={!checked} dismissOnBackdrop={false}
      onCancel={() => { if (!busy) void signOut(); }} onConfirm={() => void submit()}>
      <PolicyAgreement documents={documents} checked={checked} onChange={setChecked} />
      {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
    </ConfirmDialog>
  );
}
