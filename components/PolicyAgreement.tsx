import { useEffect, useState } from "react";
import { AppState, Linking, Pressable, Text, View } from "react-native";
import { usePathname } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { acceptPolicies, policyUrl, readPolicies, type Policy } from "@/services/policy.service";
import { Sheet, CheckRow } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { versionLabel, policyList, supportSessionPolicyNotice } from "@/lib/policies";

export function PolicyAgreement({
  documents,
  checked,
  onChange,
  google,
}: {
  documents: Policy[];
  google?: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const [linkError, setLinkError] = useState(false);
  return (
    <View className="gap-1.5 py-2">
      {documents.map((document) => (
        <Pressable
          key={document.id}
          accessibilityRole="link"
          className="flex-row items-center gap-2 border border-market-line rounded-2xl px-3 py-3 min-h-[44px]"
          onPress={() => void Linking.openURL(policyUrl(document.id)).catch(() => setLinkError(true))}
        >
          <Text className="underline text-market-ink font-semibold flex-1">{document.title}</Text>
          <Text className="text-xs text-market-muted">Version {versionLabel(document.version)}</Text>
        </Pressable>
      ))}
      {linkError ? <Text accessibilityRole="alert">Could not open the policy.</Text> : null}
      <CheckRow
        checked={checked}
        onChange={onChange}
        label={
          google
            ? "I agree to the Terms of Service and have read the Privacy Policy."
            : "I have read and agree to the " + policyList(documents) + "."
        }
      />
    </View>
  );
}

export function PendingPolicyGate() {
  const { user, refreshUser, signOut, isImpersonating } = useAuth();
  const path = usePathname();
  const documents = readPolicies(user?.pendingPolicies).filter((doc) => doc.id !== "rc_transfer");
  const userId = user?.id;
  useEffect(() => {
    if (!userId || isImpersonating) return;
    void refreshUser();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshUser();
    });
    return () => subscription.remove();
  }, [userId, isImpersonating, refreshUser]);
  if (!documents.length || path === "/auth/callback") return null;
  if (isImpersonating || user?.impersonatedBy)
    return <Text className="bg-amber-50 p-3 text-amber-900">{supportSessionPolicyNotice(documents)}</Text>;
  const versionKey = documents.map(({ id, version }) => `${id}:${version}`).join(",");
  return (
    <PendingPolicies
      key={`${user?.id}:${versionKey}`}
      documents={documents}
      refresh={refreshUser}
      signOut={signOut}
    />
  );
}

function PendingPolicies({
  documents,
  refresh,
  signOut,
}: {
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
    if (result.code === "policy_version_changed") setChecked(false);
    if (result.success || result.code === "policy_version_changed") await refresh();
    if (!result.success) setError(result.error || "Could not save your agreement. Try again.");
    setBusy(false);
  };
  return (
    <Sheet center icon="shield-checkmark-outline" title="Please review our policies">
      <Text className="text-center text-market-muted leading-6">
        To keep using Hand2Mart, read and agree to the {policyList(documents)}. Each opens in your browser.
      </Text>
      <PolicyAgreement documents={documents} checked={checked} onChange={setChecked} />
      {error ? (
        <Text accessibilityRole="alert" className="text-red-800">
          {error}
        </Text>
      ) : null}
      <Button title="Agree and continue" disabled={!checked} loading={busy} onPress={submit} />
      <Button title="Sign out" variant="ghost" disabled={busy} onPress={signOut} />
    </Sheet>
  );
}
