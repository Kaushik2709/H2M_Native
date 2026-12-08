import { useCallback, useEffect, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ChatDocument } from "@/components/chat/ChatDocument";
import { requestRoute } from "@/services/route-request";

type KycRow = {
  id: string;
  name?: string;
  dealershipName?: string;
  aadhaarFrontUrl?: string | null;
  aadhaarBackUrl?: string | null;
  documents?: {
    gst?: { url?: string };
    pan?: { url?: string };
    tradeLicense?: { url?: string };
    bank?: { chequeUrl?: string };
    addressProof?: { url?: string };
    aadhaar?: { frontUrl?: string; backUrl?: string };
  };
};
type Listing = { id: string; title: string; rc_document_url?: string | null };
type Review = { id: string; title: string; kind: "user" | "dealer" | "listing"; documents: { label: string; url?: string | null }[] };

function identityReview(row: KycRow, kind: "user" | "dealer"): Review {
  const docs = row.documents;
  return { id: row.id, title: row.dealershipName || row.name || "Identity submission", kind, documents: [
    { label: "Aadhaar front", url: row.aadhaarFrontUrl || docs?.aadhaar?.frontUrl },
    { label: "Aadhaar back", url: row.aadhaarBackUrl || docs?.aadhaar?.backUrl },
    { label: "GST certificate", url: docs?.gst?.url },
    { label: "PAN card", url: docs?.pan?.url },
    { label: "Trade licence", url: docs?.tradeLicense?.url },
    { label: "Bank cheque", url: docs?.bank?.chequeUrl },
    { label: "Address proof", url: docs?.addressProof?.url },
  ] };
}

export function AdminDocumentReview({ onRecordCheck }: { onRecordCheck: (vehicleId: string) => void }) {
  const [rows, setRows] = useState<Review[]>([]);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | Review["kind"]>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [decision, setDecision] = useState<{ row: Review; approve: boolean }>();
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [kyc, listings] = await Promise.all([
      requestRoute<{ users: KycRow[]; dealers: KycRow[] }>({ path: "/api/kyc/admin/pending" }),
      requestRoute<Listing[]>({ path: "/api/admin/listings" }),
    ]);
    const views: Review[] = [
      ...(kyc.data?.users || []).map((row) => identityReview(row, "user")),
      ...(kyc.data?.dealers || []).map((row) => identityReview(row, "dealer")),
      ...(listings.data || []).map((row): Review => ({
        id: row.id, title: row.title, kind: "listing",
        documents: [{ label: "Registration certificate", url: row.rc_document_url }],
      })),
    ];
    setRows(views);
    if (!kyc.success || !listings.success) setError("Some review queues could not be loaded. Try again.");
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    if (!decision || submitting) return;
    const { row, approve } = decision;
    const id = encodeURIComponent(row.id);
    setSubmitting(true);
    const result = row.kind === "listing"
      ? await requestRoute({ path: `/api/admin/listings/${id}/${approve ? "approve" : "reject"}`, method: "POST", body: approve ? { rcMatch: "matched" } : { reason: reason.trim() } })
      : await requestRoute({ path: `/api/kyc/admin/${row.kind}/${id}/${approve ? "verify" : "reject"}`, method: "PUT", body: approve ? {} : { reason: reason.trim() } });
    setSubmitting(false);
    if (result.success) {
      setDecision(undefined);
      await load();
    } else setError(result.error || "Could not record the decision.");
  };

  const filtered = rows.filter((row) => (kind === "all" || row.kind === kind)
    && `${row.title} ${row.id}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 800, alignSelf: "center", padding: 18, gap: 12 }}>
      <Text accessibilityRole="header" className="text-xl font-bold text-slate-950">Verification review</Text>
      {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      {loading ? <Text>Loading submissions…</Text> : rows.length === 0 && !error ? <Text>No submissions awaiting review.</Text> : null}
      <TextInput accessibilityLabel="Search review queue" placeholder="Search review queue" value={query}
        onChangeText={setQuery} className="rounded-xl border border-slate-200 bg-white p-3" />
      <View className="flex-row flex-wrap gap-2">
        {(["all", "listing", "dealer", "user"] as const).map((value) => <Button key={value}
          title={{ all: "All", listing: "Listings", dealer: "Dealers", user: "Buyers" }[value]} size="sm"
          variant={kind === value ? "primary" : "secondary"} onPress={() => setKind(value)} />)}
      </View>
      {!loading && rows.length > 0 && !filtered.length ? <Text>No matching submissions.</Text> : null}
      {!loading ? <Button title="Refresh submissions" variant="secondary" onPress={() => void load()} /> : null}
      {filtered.map((row) => (
        <View key={`${row.kind}:${row.id}`} className="gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <Text className="font-bold text-slate-950">{row.title}</Text>
          <Text className="text-slate-600">{row.kind === "listing" ? "Listing approval" : row.kind === "dealer" ? "Dealer identity" : "Buyer identity"}</Text>
          <View className="flex-row flex-wrap gap-2">
            {row.documents.map(({ label, url }) => url ? <ChatDocument key={label} url={url} label={label} /> : null)}
          </View>
          {!row.documents.some((document) => document.url) ? <Text className="text-slate-600">No supporting document attached.</Text> : null}
          <View className="flex-row flex-wrap gap-2">
            {row.kind === "listing" ? <Button title="Vehicle record checks" variant="secondary" size="sm"
              onPress={() => onRecordCheck(row.id)} /> : null}
            <Button title="Approve" size="sm" onPress={() => { setError(""); setDecision({ row, approve: true }); }} />
            <Button title="Reject" size="sm" variant="secondary" onPress={() => { setError(""); setReason(""); setDecision({ row, approve: false }); }} />
          </View>
        </View>
      ))}
      {decision ? (
        <ConfirmDialog visible title={decision.approve ? "Approve submission?" : "Reject submission?"}
          description={decision.approve && decision.row.kind === "listing" ? "Confirm that the registration certificate matches the listing." : decision.row.title}
          confirmLabel={decision.approve ? "Approve" : "Reject"} destructive={!decision.approve} loading={submitting}
          confirmDisabled={!decision.approve && !reason.trim()} onCancel={() => setDecision(undefined)} onConfirm={() => void submit()}>
          {!decision.approve ? <TextInput accessibilityLabel="Rejection reason" value={reason} onChangeText={setReason} multiline className="mt-3 rounded-xl border border-slate-200 p-3" /> : null}
          {error ? <Text accessibilityRole="alert" className="mt-2 text-red-800">{error}</Text> : null}
        </ConfirmDialog>
      ) : null}
    </ScrollView>
  );
}
