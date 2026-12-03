import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { kycService, type DealerVerificationProfile } from "@/services/kyc.service";

export function DealerVerification({ dealer, onUpdated, initialOpen = false }: {
  dealer: DealerVerificationProfile;
  onUpdated: () => Promise<void>;
  initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [gstNumber, setGstNumber] = useState(dealer.gstNumber || "");
  const [licenseNumber, setLicenseNumber] = useState(dealer.licenseNumber || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const status = dealer.verification?.status || "not_submitted";
  const labels = { not_submitted: "Documents needed", pending: "Under review", verified: "Verified", rejected: "Changes requested" };

  const submit = async () => {
    if (!gstNumber.trim() || !licenseNumber.trim()) return;
    setBusy(true);
    setError("");
    try {
      const result = await kycService.submitDealerTradeVerification({ gstNumber: gstNumber.trim().toUpperCase(), licenseNumber: licenseNumber.trim() });
      if (result.success) {
        setOpen(false);
        await onUpdated();
      } else setError(result.error || "Verification details could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="bg-white rounded-3xl p-4 border border-slate-200 mb-4 gap-2">
      <Text className="text-lg font-black text-slate-950">Dealer verification</Text>
      <Text className="text-sm font-semibold text-slate-700">{labels[status]}</Text>
      {dealer.verification?.rejectionReason ? <Text className="text-sm text-red-800">{dealer.verification.rejectionReason}</Text> : null}
      {status !== "pending" && status !== "verified" ? (
        <>
          {open ? (
            <>
              <TextInput accessibilityLabel="GSTIN" placeholder="GSTIN" autoCapitalize="characters" value={gstNumber} onChangeText={setGstNumber} className="bg-slate-50 border border-slate-200 rounded-xl p-3" />
              <TextInput accessibilityLabel="Trade licence number" placeholder="Trade licence number" value={licenseNumber} onChangeText={setLicenseNumber} className="bg-slate-50 border border-slate-200 rounded-xl p-3" />
              {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
              <Button title="Submit for verification" size="sm" loading={busy} disabled={!gstNumber.trim() || !licenseNumber.trim()} onPress={() => void submit()} />
            </>
          ) : <Button title="Add trade details" size="sm" variant="secondary" onPress={() => setOpen(true)} />}
        </>
      ) : null}
    </View>
  );
}
