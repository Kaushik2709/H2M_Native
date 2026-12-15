import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FormError, FormHeading, FormToggle, WorkflowDialog } from "@/components/ui/WorkflowForm";
import { ListingPhoto } from "@/components/ui/ListingPhoto";
import { ChatDocument } from "@/components/chat/ChatDocument";
import { useToast } from "@/components/ui/ToastBanner";
import { ShimmerBlock } from "@/components/motion/MotionPrimitives";
import { accountName, indianDate, SupportAccountPicker } from "./SupportAccountPicker";
import {
  adminService, kycDocuments, loadPendingDealers, normalizeAdminUser, normalizeDemand,
  type AdminDealer, type AdminListing, type AdminUser, type KycRow, type PendingDealers, type PlatformMetrics,
} from "@/services/admin.service";
import type { ApiResponse } from "@/types";

const tabs = [
  ["listings", "Listing reviews"], ["dealers", "Dealerships"], ["kyc", "Identity & documents"],
  ["users", "People"], ["demand", "Search demand"], ["analytics", "Platform overview"],
] as const;

type Decision =
  | { type: "listing"; row: AdminListing }
  | { type: "trade"; row: AdminDealer }
  | { type: "identity" | "identityCorrection"; row: KycRow; kind: "user" | "dealer" }
  | { type: "support" | "addAdmin" };

const amount = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const missing = (value: string | null | undefined) => value?.trim() || "Missing";
const applicantName = (row: KycRow) => row.name || row.dealershipName || row.email || "Applicant";
const dealerName = (row: AdminDealer) => row.dealershipName || row.dealership_name || "Dealership";
const tradeNumbers = (row: AdminDealer) => ({
  gst: (row.gstNumber || row.gst_number || "").trim(),
  licence: (row.licenseNumber || row.license_number || "").trim(),
});
const list = <T,>(response: ApiResponse<T[]>) => response.success && Array.isArray(response.data) ? response.data : undefined;
const data = <T,>(response: ApiResponse<T>) => response.success ? response.data : undefined;
const blankAdmin = { firstName: "", lastName: "", email: "", password: "", phone: "" };

function dealerAddress(row: AdminDealer) {
  const address = row.businessAddress ?? row.business_address ?? row.address;
  if (typeof address === "string") return address.trim();
  if (!address || typeof address !== "object") return "";
  const parts = address as Record<string, unknown>;
  return ["street", "city", "state", "pincode"].map((key) => parts[key]).filter((part) => typeof part === "string" && part.trim()).join(", ");
}

function Metric({ label, value, detail }: { label: string; value?: number; detail?: string }) {
  return <View className="grow basis-[128px] gap-1 border-l-2 border-market-primary px-3 py-2">
    <Text className="text-sm font-semibold text-market-muted">{label}</Text>
    <Text className="text-2xl font-black text-market-ink">{value == null ? "—" : amount.format(value)}</Text>
    {detail ? <Text className="text-xs text-market-muted">{detail}</Text> : null}
  </View>;
}

function ListingReview({ row, matched, onMatched, reason, onReason, busy, onApprove, onCorrect }: {
  row: AdminListing; matched: boolean; onMatched: (value: boolean) => void; reason: string; onReason: (value: string) => void;
  busy: boolean; onApprove: () => void; onCorrect: () => void;
}) {
  return <>
    <FormHeading>{row.title}</FormHeading>
    <Text className="text-market-muted">{[row.year, row.brand, row.model, row.variant || "Variant not recorded"].filter(Boolean).join(" · ")}</Text>
    <View className="flex-row flex-wrap gap-2">
      {(row.images || []).slice(0, 3).map((uri, index) => <ListingPhoto key={index} label={`Listing photo ${index + 1}`} uri={uri}
        style={{ width: 145, height: 96, borderRadius: 10 }} />)}
    </View>
    <Text className="text-market-ink">Registration number · {missing(row.registration_number)}</Text>
    <Text className="text-market-ink">Registered name · {missing(row.rc_registered_name)}</Text>
    <Text className="text-market-ink">{row.dealer?.dealership_name || "Dealer"} · {row.dealer?.status || "Business status unavailable"}</Text>
    {row.rc_document_url ? <>
      {!row.registration_number || !row.rc_registered_name ? <Text className="text-market-muted">Check the missing registration details on the uploaded RC.</Text> : null}
      <ChatDocument url={row.rc_document_url} label="Open RC" />
    </> : <FormError>RC missing. Request a correction before approving.</FormError>}
    {(row.certificate_images || []).map((url, index) => <ChatDocument key={index} url={url} label={`Supporting document ${index + 1}`} />)}
    <FormToggle label="I reviewed the documents and matched the owner and vehicle identifiers." value={matched}
      disabled={busy || !row.rc_document_url} onChange={onMatched} />
    <Button title="Approve & publish" disabled={!matched || !row.rc_document_url} loading={busy} onPress={onApprove} />
    <Input label="Correction notes" value={reason} multiline editable={!busy} onChangeText={onReason} placeholder="Explain what the seller needs to correct." />
    <Button title="Request correction" variant="secondary" disabled={busy || reason.trim().length < 5} onPress={onCorrect} />
  </>;
}

export function AdminWorkspace() {
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const tab = tabs.find(([key]) => key === tabParam)?.[0] || "listings";
  const router = useRouter();
  const { showToast } = useToast();
  const [query, setQuery] = useState("");
  const [metrics, setMetrics] = useState<PlatformMetrics>({});
  const [listings, setListings] = useState<AdminListing[]>([]);
  const [recentDealers, setRecentDealers] = useState<AdminDealer[]>([]);
  const [pendingDealers, setPendingDealers] = useState<PendingDealers>();
  const [people, setPeople] = useState<AdminUser[]>([]);
  const [identities, setIdentities] = useState<{ users: KycRow[]; dealers: KycRow[] }>({ users: [], dealers: [] });
  const [demand, setDemand] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [partial, setPartial] = useState(false);
  const [decision, setDecision] = useState<Decision>();
  const [reason, setReason] = useState("");
  const [matched, setMatched] = useState(false);
  const [admin, setAdmin] = useState(blankAdmin);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const refreshGeneration = useRef(0);
  const actionLock = useRef(false);

  const refresh = useCallback(async () => {
    const generation = ++refreshGeneration.current;
    setLoading(true);
    setPartial(false);
    const [platform, reviews, latest, applications, users, kyc, demandRows] = await Promise.all([
      adminService.metrics().then(data), adminService.listings().then(list), adminService.dealers().then(list),
      loadPendingDealers(), adminService.users().then(list), adminService.kyc().then(data), adminService.demand().then(list),
    ]);
    if (generation !== refreshGeneration.current) return;
    if (platform) setMetrics(platform);
    if (reviews) setListings(reviews);
    if (latest) setRecentDealers(latest);
    if (applications) setPendingDealers(applications);
    if (users) setPeople(users);
    const identityLoaded = Array.isArray(kyc?.users) && Array.isArray(kyc?.dealers);
    if (identityLoaded) setIdentities(kyc);
    if (demandRows) setDemand(demandRows);
    setPartial(!platform || !reviews || !latest || !applications || applications.incomplete || !users || !identityLoaded || !demandRows);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    return () => { refreshGeneration.current += 1; };
  }, [refresh]);
  useEffect(() => { setQuery(""); }, [tab]);

  const open = (next: Decision) => {
    setMatched(false);
    setReason("");
    setActionError("");
    setAdmin(blankAdmin);
    setDecision(next);
  };

  const mutate = async (request: () => Promise<ApiResponse<unknown>>, success: string) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setActionError("");
    try {
      const result = await request();
      if (!result.success) {
        const error = result.error || "Could not complete the action.";
        setActionError(error);
        showToast("Action failed", error, "error");
        return;
      }
      showToast(success, result.message, "success");
      setDecision(undefined);
      setAdmin(blankAdmin);
      await refresh();
    } finally {
      setBusy(false);
      actionLock.current = false;
    }
  };

  const search = query.trim().toLowerCase();
  const filter = <T,>(rows: T[]) => search ? rows.filter((row) => JSON.stringify(row).toLowerCase().includes(search)) : rows;
  const pending = pendingDealers?.rows || recentDealers.filter((row) => row.status === "pending");
  const dealerCount = Math.max(pendingDealers?.total ?? 0, pending.length);
  const distinctDealers = [...new Map([...recentDealers, ...pending].map((row) => [row.id, row])).values()];
  const pendingKeys = new Set(pending.map((row) => row.id));
  const combinedDealers = [...pending, ...distinctDealers.filter((row) => !pendingKeys.has(row.id))];
  const identityCount = identities.users.length + identities.dealers.length;
  const counts: Record<string, number> = { listings: listings.length, dealers: dealerCount, kyc: identityCount };
  const empty = (message: string) => <Text className="py-6 text-market-muted">{message}</Text>;
  const close = () => setDecision(undefined);

  return <>
    <ScrollView className="flex-1 bg-market-canvas" keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ width: "100%", maxWidth: 1050, alignSelf: "center", padding: 18, paddingBottom: 44, gap: 18 }}>
      <View className="gap-2">
        <Text className="font-bold text-market-green">Hand2Mart</Text>
        <Text accessibilityRole="header" className="text-3xl font-black text-market-ink">Admin workspace</Text>
        <View className="flex-row flex-wrap gap-2">
          <Button title="Refresh" variant="secondary" size="sm" leftIcon="refresh-outline" disabled={loading || busy} onPress={() => void refresh()} />
          <Button title="Add admin" size="sm" disabled={busy} onPress={() => open({ type: "addAdmin" })} />
          <Button title="Conversations" variant="ghost" size="sm" onPress={() => router.push("/chat")} />
          <Button title="Visit marketplace" variant="ghost" size="sm" onPress={() => router.push("/vehicles")} />
        </View>
      </View>
      <View className="flex-row flex-wrap gap-2 py-2">
        <Metric label="Listings to review" value={loading ? undefined : listings.length} />
        <Metric label="Dealer applications" value={loading ? undefined : dealerCount} />
        <Metric label="Identity reviews" value={loading ? undefined : identityCount} />
        <Metric label="Marketplace vehicles" value={metrics.totalVehicles} />
      </View>
      <View accessibilityRole="tablist" className="flex-row flex-wrap gap-2">
        {tabs.map(([key, label]) => <View key={key} style={{ flexGrow: 1, flexBasis: 138 }}>
          <Button accessibilityRole="tab" title={counts[key] ? `${label} · ${counts[key]}` : label}
          accessibilityLabel={label} accessibilityState={{ selected: key === tab }} size="sm" variant={key === tab ? "primary" : "secondary"}
          onPress={() => { setQuery(""); router.setParams({ tab: key }); }} />
        </View>)}
      </View>
      {partial ? <View className="gap-2 rounded-xl bg-amber-50 p-3">
        <Text accessibilityRole="alert" className="text-amber-950">Some workspace data could not be loaded. Refresh to retry.</Text>
        <Button title="Retry" size="sm" variant="secondary" onPress={() => void refresh()} />
      </View> : null}
      {tab !== "analytics" ? <Input label="Search current view" value={query} onChangeText={setQuery} /> : null}
      {loading ? <View accessibilityLabel="Loading workspace" className="gap-2">
        {[0, 1, 2].map((index) => <ShimmerBlock key={index} height={66} borderRadius={10} />)}
      </View> : null}
      {!loading && tab === "listings" ? <View className="gap-2">
        <FormHeading>Listing reviews</FormHeading>
        {filter(listings).length ? filter(listings).map((row) => <View key={row.id} className="gap-2 border-t border-market-line py-3">
          <View className="flex-row gap-3">
            <ListingPhoto uri={row.images?.[0]} label={row.title} style={{ width: 100, height: 76, borderRadius: 8 }} />
            <View className="flex-1 items-start gap-1">
              <Text className="font-bold text-market-ink">{row.title}</Text>
              <Badge label="Needs review" tone="warning" />
              <Text className="text-market-muted">{row.dealer?.dealership_name || "Dealer"}{row.city ? ` · ${row.city}` : ""}</Text>
              <Text className="font-semibold text-market-ink">{inr.format(Number(row.price))}</Text>
            </View>
          </View>
          <Text className="text-market-muted">{row.rc_document_url ? "RC uploaded" : "RC missing"} · {row.certificate_images?.length || 0} supporting documents</Text>
          <View className="self-start"><Button title="Review listing" size="sm" variant="secondary" disabled={busy} onPress={() => open({ type: "listing", row })} /></View>
        </View>) : empty(search ? "No matching listings" : "The review queue is clear")}
      </View> : null}
      {!loading && tab === "dealers" ? <View className="gap-2">
        <FormHeading>Dealerships</FormHeading>
        {pendingDealers?.incomplete ? <Text className="text-market-muted">Showing {pending.length} of {dealerCount} pending applications.</Text> : null}
        {filter(combinedDealers).length ? filter(combinedDealers).map((row) => {
          const { gst, licence } = tradeNumbers(row);
          return <View key={row.id} className="items-start gap-2 border-t border-market-line py-3">
            <Text className="font-bold text-market-ink">{dealerName(row)}</Text>
            <Text className="text-market-muted">{dealerAddress(row) || "Address missing"}</Text>
            <Badge label={row.status || "Unknown"} tone={row.status === "verified" ? "success" : "warning"} />
            <Text className="text-market-ink">GSTIN · {missing(gst)}</Text><Text className="text-market-ink">Trade licence · {missing(licence)}</Text>
            {row.status !== "verified" ? <Button title="Review business" size="sm" variant="secondary" disabled={busy || !gst || !licence}
              onPress={() => open({ type: "trade", row })} /> : null}
          </View>;
        }) : empty(search ? "No matching dealerships" : "No dealerships found")}
      </View> : null}
      {!loading && tab === "kyc" ? <View className="gap-2">
        <FormHeading>Identity & documents</FormHeading>
        {!identityCount ? empty("The identity review queue is clear") : (["user", "dealer"] as const).flatMap((kind) =>
          filter(kind === "user" ? identities.users : identities.dealers).map((row) => {
            const documents = kycDocuments(row);
            return <View key={`${kind}:${row.verificationId || row.id}`} className="gap-2 border-t border-market-line py-3">
              <View className="flex-row items-center flex-wrap gap-2"><Text className="font-bold text-market-ink">{applicantName(row)}</Text>
                <Badge label={(row.userType || kind).replaceAll("_", " ")} /></View>
              {row.email ? <Text className="text-market-muted">{row.email}</Text> : null}
              <Text className="text-market-muted">{indianDate(row.submittedAt) || "Awaiting review"}</Text>
              {documents.length ? documents.map(({ label, url }, index) => <ChatDocument key={index} url={url} label={label} />) :
                <Text className="text-amber-900">No document links were returned for this application.</Text>}
              <View className="flex-row flex-wrap gap-2">
                <Button title="Review & approve" size="sm" disabled={busy || !documents.length} onPress={() => open({ type: "identity", row, kind })} />
                <Button title="Request correction" size="sm" variant="secondary" disabled={busy} onPress={() => open({ type: "identityCorrection", row, kind })} />
              </View>
            </View>;
          }))}
      </View> : null}
      {!loading && tab === "users" ? <View className="gap-2">
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <FormHeading>People</FormHeading>
          <Button title="Open support session" size="sm" variant="secondary" disabled={busy} onPress={() => open({ type: "support" })} />
        </View>
        {filter(people).length ? filter(people).map((row) => {
          const account = normalizeAdminUser(row);
          return <View key={account.id} className="flex-row flex-wrap items-center justify-between gap-2 border-t border-market-line py-3">
            <View className="grow basis-[175px]"><Text className="font-bold text-market-ink">{accountName(account)}</Text>
              <Text className="text-market-muted">{account.email}</Text></View>
            <View className="flex-row flex-wrap gap-2"><Badge label={account.userType.replaceAll("_", " ")} />
              <Badge label={account.isKycVerified ? "Verified" : "Not verified"} tone={account.isKycVerified ? "success" : "neutral"} /></View>
          </View>;
        }) : empty(search ? "No matching people" : "No people found")}
      </View> : null}
      {!loading && tab === "demand" ? <View className="gap-2">
        <FormHeading>Search demand</FormHeading>
        {filter(demand).length ? filter(demand).map((raw, index) => {
          const row = normalizeDemand(raw, index);
          return <View key={row.id} className="gap-2 border-t border-market-line py-3">
            <Text className="text-xs font-semibold text-market-muted">Car searched</Text>
            <Text className="font-bold text-market-ink">{[row.year, row.brand, row.model, row.variant].filter(Boolean).join(" ")}</Text>
            {row.inCatalogue === false ? <Text className="text-market-muted">not in the catalogue yet</Text> : null}
            <View className="flex-row flex-wrap gap-4">
              {[["Searches", amount.format(row.searches)], ["Live stock", row.inStock ? `${amount.format(row.liveListings)} live` : "None in stock"],
                ["Last searched", indianDate(row.lastSearchedAt) || "—"]].map(([label, value]) =>
                <View key={label} className="gap-1"><Text className="text-xs text-market-muted">{label}</Text><Text className="font-semibold text-market-ink">{value}</Text></View>)}
            </View>
          </View>;
        }) : empty(demand.length ? "No matching searches" : "No vehicle searches have been recorded yet")}
      </View> : null}
      {!loading && tab === "analytics" ? <View className="gap-3">
        <FormHeading>Platform overview</FormHeading>
        <View className="flex-row flex-wrap gap-3">
          <Metric label="Registered users" value={metrics.totalUsers} />
          <Metric label="Registered dealerships" value={metrics.totalDealers} detail={`${amount.format(metrics.pendingDealerVerifications ?? 0)} awaiting verification`} />
          <Metric label="Completed transactions" value={metrics.totalTransactions} />
          <Metric label="Active auctions" value={metrics.activeAuctions} />
        </View>
      </View> : null}
    </ScrollView>
    {decision?.type === "listing" ? <WorkflowDialog title="Review listing" busy={busy} onClose={close}>
      <ListingReview row={decision.row} matched={matched} onMatched={setMatched} reason={reason} onReason={setReason} busy={busy}
        onApprove={() => void mutate(() => adminService.approveListing(decision.row.id), "Listing approved and published")}
        onCorrect={() => void mutate(() => adminService.correctListing(decision.row.id, reason.trim()), "Correction requested")} />
      <FormError>{actionError}</FormError>
    </WorkflowDialog> : null}
    {decision?.type === "trade" || decision?.type === "identity" ? <WorkflowDialog title="Confirm your document review"
      busy={busy} onClose={close} closeLabel="Go back">
      <Text className="text-market-ink">{decision.type === "trade" ? dealerName(decision.row) : applicantName(decision.row)}</Text>
      {decision.type === "trade" ? <>
        <Text className="text-market-muted">GSTIN · {tradeNumbers(decision.row).gst}</Text>
        <Text className="text-market-muted">Trade licence · {tradeNumbers(decision.row).licence}</Text>
      </> : null}
      <Text className="text-market-muted">Confirm that you reviewed the documents and matched the applicant’s identity and business details where applicable.</Text>
      <FormError>{actionError}</FormError>
      <Button title="Documents reviewed — approve" loading={busy} onPress={() => {
        if (decision.type === "trade") void mutate(() => adminService.verifyTrade(decision.row.id), "Business verified");
        else void mutate(() => adminService.decideKyc(decision.kind, decision.row.id), "Identity approved");
      }} />
    </WorkflowDialog> : null}
    {decision?.type === "identityCorrection" ? <WorkflowDialog title={`Request correction for ${applicantName(decision.row)}`} busy={busy} onClose={close}>
      <Input label="Correction reason" value={reason} onChangeText={setReason} multiline editable={!busy} />
      <FormError>{actionError}</FormError>
      <Button title="Request correction" loading={busy} disabled={reason.trim().length < 5}
        onPress={() => void mutate(() => adminService.decideKyc(decision.kind, decision.row.id, reason), "Correction requested")} />
    </WorkflowDialog> : null}
    {decision?.type === "support" ? <SupportAccountPicker onClose={close} /> : null}
    {decision?.type === "addAdmin" ? <WorkflowDialog title="Add an administrator" busy={busy} onClose={close}>
      {([["firstName", "First name"], ["lastName", "Last name"], ["email", "Email"], ["password", "Password"], ["phone", "Phone (optional)"]] as const).map(([key, label]) =>
        <Input key={key} label={label} value={admin[key]} onChangeText={(value) => setAdmin((old) => ({ ...old, [key]: value }))} editable={!busy}
          autoCapitalize={key === "email" || key === "password" ? "none" : undefined} secureTextEntry={key === "password"}
          autoComplete={key === "password" ? "new-password" : key === "email" ? "email" : undefined}
          keyboardType={key === "email" ? "email-address" : key === "phone" ? "phone-pad" : "default"} />)}
      <FormError>{actionError}</FormError>
      <Button title="Create administrator" loading={busy} onPress={() => {
        const firstName = admin.firstName.trim();
        const lastName = admin.lastName.trim();
        const email = admin.email.trim();
        if (!firstName || !lastName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || admin.password.length < 8) {
          setActionError("Enter first and last names, a valid email and a password of at least eight characters.");
          return;
        }
        void mutate(() => adminService.addAdmin({ firstName, lastName, email, password: admin.password, phone: admin.phone.trim() || undefined }), "Administrator created");
      }} />
    </WorkflowDialog> : null}
  </>;
}
