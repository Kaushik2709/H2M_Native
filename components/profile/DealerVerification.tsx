import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FormError, FormHeading, WorkflowDialog } from "@/components/ui/WorkflowForm";
import { useToast } from "@/components/ui/ToastBanner";
import { authService } from "@/services/auth.service";
import { dealerVerificationStatus, kycService, type DealerVerificationProfile } from "@/services/kyc.service";

export function TradeVerificationDialog({ dealer, onClose, onSubmitted }: {
  dealer?: DealerVerificationProfile | null;
  onClose: () => void;
  onSubmitted: (gst: string, licence: string) => void | Promise<void>;
}) {
  const { showToast } = useToast();
  const [gst, setGst] = useState(dealer?.gstNumber || "");
  const [licence, setLicence] = useState(dealer?.licenseNumber || "");
  const [name, setName] = useState(dealer?.dealershipName || "");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState("");
  const validGst = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/.test(gst);

  const submit = async () => {
    if (locked.current) return;
    if (!validGst || licence.trim().length < 4) {
      setError("Enter a valid GSTIN and a trade licence number with at least four characters.");
      return;
    }
    const identity = authService.getIdentityVersion();
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await kycService.submitDealerTradeVerification({
        gstNumber: gst, licenseNumber: licence.trim(), dealershipName: name.trim() || undefined,
      });
      if (identity !== authService.getIdentityVersion()) return;
      if (!result.success) {
        setError(result.error || "Verification details could not be saved.");
        return;
      }
      showToast("Sent for verification", "We’ll let you know when your business details have been reviewed.", "success");
      onClose();
      await onSubmitted(gst, licence.trim());
    } finally {
      setBusy(false);
      locked.current = false;
    }
  };

  return <WorkflowDialog title="Verify GSTIN and trade licence" busy={busy} onClose={onClose}>
    <FormError>{dealer?.verification?.rejectionReason || undefined}</FormError>
    <Input label="GSTIN" value={gst} onChangeText={(text) => setGst(text.toUpperCase().replace(/\s/g, "").slice(0, 15))}
      autoCapitalize="characters" autoCorrect={false} editable={!busy} />
    <Input label="Trade licence number" value={licence} onChangeText={setLicence} editable={!busy} />
    <Input label="Dealership name (optional)" value={name} onChangeText={setName} editable={!busy} />
    <FormError>{error}</FormError>
    <Button title="Send for verification" loading={busy} disabled={!gst || !licence.trim()} onPress={() => void submit()} />
  </WorkflowDialog>;
}

export function DealerVerification({ dealer, onOpen }: { dealer: DealerVerificationProfile | null; onOpen: () => void }) {
  const status = dealerVerificationStatus(dealer);
  const labels = { not_submitted: "Trade details needed", pending: "Waiting for business verification", verified: "Verified", rejected: "Changes requested" };
  const submitted = dealer?.verification?.submittedAt;
  return <View className="mb-4 gap-2 rounded-2xl border border-market-line bg-white p-4">
    <FormHeading>Business verification</FormHeading>
    <Text className="font-semibold text-market-ink">{status ? labels[status] : "Status unavailable"}</Text>
    {status === "pending" && submitted ? <Text className="text-market-muted">Submitted {new Date(submitted).toLocaleDateString("en-IN")}</Text> : null}
    <FormError>{dealer?.verification?.rejectionReason || undefined}</FormError>
    {status === "not_submitted" || status === "rejected" ? <Button title={status === "rejected" ? "Fix business details" : "Verify GSTIN and trade licence"}
      size="sm" variant="secondary" onPress={onOpen} /> : null}
  </View>;
}
