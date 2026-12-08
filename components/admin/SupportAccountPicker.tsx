import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Text, View } from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FormError, FormSelect, WorkflowDialog } from "@/components/ui/WorkflowForm";
import { adminService, normalizeAdminUser, type AdminUser } from "@/services/admin.service";
import type { User } from "@/types";

const roles = [{ value: "all", label: "All Users" }, { value: "buyer", label: "Buyers" },
  { value: "dealer", label: "Dealers" }, { value: "p2p_seller", label: "P2P Sellers" }];

export const accountName = (account: User) => [account.firstName, account.lastName].filter(Boolean).join(" ") || account.email || "Account";

export function SupportAccountPicker({ onClose }: { onClose: () => void }) {
  const { user, startSupportSession } = useAuth();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [attempt, setAttempt] = useState(0);
  const [rows, setRows] = useState<AdminUser[]>([]);
  const [chosen, setChosen] = useState<User>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const locked = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void adminService.users().then((result) => {
      if (!active) return;
      if (result.success && Array.isArray(result.data)) setRows(result.data);
      else setError(result.error || "Could not load accounts.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [attempt]);

  const start = async () => {
    if (!chosen?.isActive || locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await startSupportSession(chosen.id, chosen);
      if (!result.success) setError(result.error || "Could not start the support session.");
      else onClose();
    } finally {
      setBusy(false);
      locked.current = false;
    }
  };

  const matches = rows.map((row) => ({ row, account: normalizeAdminUser(row) })).filter(({ account }) =>
    account.id !== user?.id && (role === "all" || role === account.userType) &&
    `${accountName(account)} ${account.email} ${account.phone || ""}`.toLowerCase().includes(query.trim().toLowerCase()));

  return <WorkflowDialog title={chosen ? "Start impersonation?" : "Open support session"} onClose={chosen ? () => { setChosen(undefined); setError(""); } : onClose}
    closeLabel={chosen ? "Go back" : "Close"} busy={busy}>
    {chosen ? <>
      <Text className="text-market-ink">You’ll open the account for {accountName(chosen)} and actions will run as that user. The start is recorded.</Text>
      <FormError>{error}</FormError>
      <Button title="Start Impersonation" loading={busy} onPress={() => void start()} />
    </> : <>
      <Input label="Search name, email or phone" value={query} onChangeText={setQuery} />
      <FormSelect label="Role" value={role} onChange={setRole} options={roles} />
      {loading ? <ActivityIndicator accessibilityLabel="Loading accounts" /> : error ? <>
        <FormError>{error}</FormError><Button title="Retry" variant="secondary" onPress={() => setAttempt((n) => n + 1)} />
      </> : !matches.length ? <Text className="text-market-muted">No matching accounts.</Text> : matches.map(({ account, row }) => {
        const name = accountName(account);
        const lastLogin = indianDate(row.lastLoginAt || row.lastLogin || row.last_login_at || row.last_login);
        return <View key={account.id} className="gap-2 border-t border-market-line pt-3">
          <View className="flex-row items-center gap-2">
            {account.avatarUrl ? <Image source={{ uri: account.avatarUrl }} style={{ width: 38, height: 38, borderRadius: 19 }} /> :
              <Text className="rounded-full bg-emerald-50 p-2 font-bold text-market-green">{name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</Text>}
            <Text className="flex-1 font-bold text-market-ink">{name}</Text>
          </View>
          <View className="flex-row flex-wrap gap-1"><Badge label={account.userType.replaceAll("_", " ")} />
            {!account.isActive ? <Badge label="Inactive" tone="warning" /> : null}
            <Badge label={account.isKycVerified ? "KYC Verified" : "KYC Pending"} tone={account.isKycVerified ? "success" : "neutral"} />
          </View>
          <Text className="text-market-muted">{account.email}{account.phone ? ` · ${account.phone}` : ""}</Text>
          <Text className="text-market-muted">Last login {lastLogin || "—"}</Text>
          <Button title="Impersonate" variant="secondary" disabled={!account.isActive} onPress={() => setChosen(account)} />
        </View>;
      })}
    </>}
  </WorkflowDialog>;
}

export function indianDate(value?: string) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : undefined;
}
