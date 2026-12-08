import { useEffect, useState } from "react";
import { Platform, ScrollView, Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { requestRoute } from "@/services/route-request";

const documents = [
  ["gstCertificate", "GST certificate"], ["panCard", "PAN card"],
  ["tradeLicense", "Trade licence"], ["bankStatement", "Bank statement"],
  ["addressProof", "Business address proof"], ["aadhaarFront", "Aadhaar front"], ["aadhaarBack", "Aadhaar back"],
] as const;
const required = ["gstCertificate", "panCard", "aadhaarFront", "aadhaarBack"] as const;
const businessFields = [
  ["businessName", "Business name"], ["businessType", "Business type"], ["gstNumber", "GSTIN"],
  ["panNumber", "PAN"], ["tradeLicenseNumber", "Trade licence number"],
] as const;
const addressFields = [
  ["businessAddress", "Street address"], ["city", "City"], ["state", "State"], ["pincode", "PIN code"],
  ["contactPhone", "Business phone"], ["contactEmail", "Business email"],
] as const;
type Status = {
  status?: string;
  rejectionReason?: string;
  documents?: {
    gst?: { number?: string; url?: string };
    pan?: { number?: string; url?: string };
    tradeLicense?: { number?: string; url?: string };
    aadhaar?: { frontUrl?: string; backUrl?: string };
  };
};

export function DealerKycForm() {
  const [files, setFiles] = useState<Record<string, DocumentPicker.DocumentPickerAsset>>({});
  const [form, setForm] = useState<Record<string, string>>({});
  const [step, setStep] = useState(0);
  const [current, setCurrent] = useState<Status>();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const existing = current?.documents;
  const onFile: Record<string, string | undefined> = {
    gstCertificate: existing?.gst?.url, panCard: existing?.pan?.url,
    aadhaarFront: existing?.aadhaar?.frontUrl, aadhaarBack: existing?.aadhaar?.backUrl,
  };

  const loadStatus = async () => {
    const result = await requestRoute<Status>({ path: "/api/kyc/dealer/status" });
    if (result.success) {
      setCurrent(result.data);
      const saved = result.data?.documents;
      setForm((previous) => ({
        gstNumber: saved?.gst?.number || "", panNumber: saved?.pan?.number || "",
        tradeLicenseNumber: saved?.tradeLicense?.number || "", ...previous,
      }));
    } else {
      setError(result.error || "Could not load the current verification.");
    }
  };

  useEffect(() => { void loadStatus(); }, []);

  const pick = async (key: string) => {
    setError("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["image/jpeg", "image/png", "image/webp", "application/pdf"], copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets[0]) return;
      const file = result.assets[0];
      if ((file.size ?? 0) > 5 * 1024 * 1024) {
        setError("Choose a file that is 5 MB or smaller.");
        return;
      }
      setFiles((previous) => ({ ...previous, [key]: file }));
    } catch {
      setError("The document picker could not be opened.");
    }
  };

  const submit = async () => {
    if (busy) return;
    if (required.some((key) => !files[key] && !onFile[key])) {
      setError("Add the GST certificate, PAN card, and both sides of the Aadhaar card.");
      return;
    }
    if (!Object.keys(files).length && !Object.values(form).some((value) => value.trim())) {
      setError("Add a document or update the business details first.");
      return;
    }
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const body = new FormData();
      Object.entries(form).forEach(([key, value]) => { if (value.trim()) body.append(key, value.trim()); });
      for (const [field, asset] of Object.entries(files)) {
        if (Platform.OS === "web") {
          const file = asset.file || await fetch(asset.uri).then((res) => {
            if (!res.ok) throw new Error("Could not read one of the selected files.");
            return res.blob();
          });
          if (!file) throw new Error("Could not read one of the selected files.");
          body.append(field, file, asset.name);
        } else {
          const type = asset.mimeType || (asset.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg");
          body.append(field, { uri: asset.uri, name: asset.name, type } as unknown as Blob);
        }
      }
      const result = await requestRoute({ path: "/api/kyc/dealer", method: "POST", body });
      if (result.success) {
        setFiles({});
        setStatus(result.message || "Documents sent for verification.");
        await loadStatus();
      } else setError(result.error || "Could not submit the documents.");
    } catch {
      setError("Could not prepare the selected documents.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 800, alignSelf: "center", padding: 18, gap: 12 }}>
      <Text accessibilityRole="header" className="text-xl font-bold">Dealership verification</Text>
      {current?.status ? <Text className="capitalize">Status · {current.status.replaceAll("_", " ")}</Text> : null}
      {current?.rejectionReason ? <Text className="text-red-800">{current.rejectionReason}</Text> : null}
      <Text className="font-semibold">Step {step + 1} of 3 · {["Business details", "Address and contact", "Documents"][step]}</Text>
      {step < 2 ? (step === 0 ? businessFields : addressFields).map(([key, label]) => (
        <Input key={key} label={label} value={form[key] || ""} onChangeText={(value) => setForm((previous) => ({ ...previous, [key]: value }))} />
      )) : <>
        <Text>Upload a photo or PDF. Maximum 5 MB per file.</Text>
        {documents.map(([key, label]) => <View key={key} className="gap-1">
          <Button title={files[key] || onFile[key] ? `Replace ${label}` : `Add ${label}`}
            variant="secondary" disabled={busy} onPress={() => void pick(key)} />
          {files[key] ? <Text>{files[key].name}</Text> : onFile[key] ? <Text>On file</Text> : null}
          {files[key] ? <Button title={`Remove selected ${label}`} variant="ghost" size="sm" disabled={busy}
            onPress={() => setFiles((previous) => Object.fromEntries(Object.entries(previous).filter(([id]) => id !== key)))} /> : null}
        </View>)}
      </>}
      {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      {status ? <Text accessibilityLiveRegion="polite" className="text-emerald-800">{status}</Text> : null}
      <View className="flex-row flex-wrap gap-2">
        {step > 0 ? <Button title="Back" variant="secondary" disabled={busy} onPress={() => setStep(step - 1)} /> : null}
        {step < 2 ? <Button title="Continue" onPress={() => { setError(""); setStep(step + 1); }} />
          : <Button title="Submit for verification" loading={busy} onPress={() => void submit()} />}
      </View>
    </ScrollView>
  );
}
