import { useState } from "react";
import { Platform, ScrollView, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Button } from "@/components/ui/Button";
import { requestRoute } from "@/services/route-request";

const documents = [
  ["gstCertificate", "GST certificate"],
  ["panCard", "PAN card"],
  ["tradeLicense", "Trade licence"],
  ["bankStatement", "Bank statement"],
  ["addressProof", "Business address proof"],
  ["aadhaarFront", "Aadhaar front"],
  ["aadhaarBack", "Aadhaar back"],
] as const;

export function DealerKycForm() {
  const [files, setFiles] = useState<Record<string, ImagePicker.ImagePickerAsset>>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const body = new FormData();
      for (const [field, asset] of Object.entries(files)) {
        const name = asset.fileName || `${field}.jpg`;
        if (Platform.OS === "web") {
          const response = await fetch(asset.uri);
          if (!response.ok) throw new Error("Could not read one of the selected files.");
          body.append(field, await response.blob(), name);
        } else {
          body.append(field, { uri: asset.uri, name, type: asset.mimeType || "image/jpeg" } as unknown as Blob);
        }
      }
      const result = await requestRoute({ path: "/api/kyc/dealer", method: "POST", body });
      if (result.success) {
        setFiles({});
        setStatus(result.message || "Documents sent for verification.");
      } else setError(result.error || "Could not submit the documents.");
    } catch {
      setError("Could not prepare the selected documents.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ width: "100%", maxWidth: 800, alignSelf: "center", padding: 18, gap: 12 }}>
      <Text accessibilityRole="header" className="text-xl font-black text-slate-950">Dealership documents</Text>
      <Text className="text-slate-600">Select only the documents needed for your dealership’s verification.</Text>
      {documents.map(([key, label]) => (
        <View key={key} className="flex-row items-center gap-2">
          <View className="flex-1">
            <Button title={files[key] ? `Replace ${label}` : `Add ${label}`} variant="secondary" size="sm" disabled={busy} onPress={async () => {
              try {
                const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
                if (!result.canceled && result.assets[0]) {
                  const file = result.assets[0];
                  setFiles((current) => ({ ...current, [key]: file }));
                  setError("");
                }
              } catch {
                setError("The image picker could not be opened.");
              }
            }} />
          </View>
          {files[key] ? <Button title={`Remove ${label}`} variant="ghost" size="sm" disabled={busy} onPress={() => setFiles((current) => {
            const next = { ...current };
            delete next[key];
            return next;
          })} /> : null}
        </View>
      ))}
      {error ? <Text accessibilityRole="alert" className="text-red-800">{error}</Text> : null}
      {status ? <Text accessibilityLiveRegion="polite" className="text-emerald-800">{status}</Text> : null}
      <Button title="Submit dealership documents" loading={busy} disabled={!Object.keys(files).length} onPress={() => void submit()} />
    </ScrollView>
  );
}
