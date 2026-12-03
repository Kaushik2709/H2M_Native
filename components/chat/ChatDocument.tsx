import { useState } from "react";
import { Linking, Modal, Platform, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { File, Paths } from "expo-file-system";
import { randomUUID } from "expo-crypto";
import * as Sharing from "expo-sharing";
import { Button } from "@/components/ui/Button";
import { API_BASE } from "@/config/api";
import { authService } from "@/services/auth.service";

const privateDocument = /^\/api\/chat\/documents\/[\w-]+\/[\w.-]+$/;

export function ChatDocument({ url, type, label: customLabel }: { url: string; type?: string; label?: string }) {
  const [preview, setPreview] = useState<{ uri: string; headers?: Record<string, string> } | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  let address: URL;
  try {
    address = new URL(url, API_BASE);
    if (!["http:", "https:"].includes(address.protocol) || address.username || address.password) throw new Error();
  } catch {
    return <Text className="text-slate-500">Attachment unavailable</Text>;
  }

  const privatePath = privateDocument.test(address.pathname) ? address.pathname : null;

  const open = async () => {
    setError("");
    setPreviewError(false);
    if (!privatePath) {
      if (customLabel && /\.pdf$/i.test(address.pathname)) {
        try { await Linking.openURL(address.href); } catch { setError("Could not open the document."); }
      } else setPreview({ uri: address.href });
      return;
    }

    setBusy(true);
    try {
      const response = await authService.makeAuthenticatedRequest(privatePath);
      if (!response.ok) throw new Error("You do not have access to this attachment, or it is unavailable.");
      const mime = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!/^(image\/(jpeg|jpg|png|webp|gif)|application\/pdf)$/.test(mime)) throw new Error("Unsupported attachment type.");
      if (Platform.OS === "web") {
        const objectUrl = URL.createObjectURL(await response.blob());
        const anchor = document.createElement("a");
        anchor.href = objectUrl;
        anchor.download = mime === "application/pdf" ? "hand2mart-document.pdf" : `hand2mart-image.${mime.split("/")[1]}`;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      } else if (mime.startsWith("image/")) {
        const token = authService.getToken();
        setPreview({ uri: API_BASE + privatePath, headers: token ? { Authorization: `Bearer ${token}` } : {} });
      } else {
        const pdf = new File(Paths.cache, `hand2mart-${randomUUID()}.pdf`);
        try {
          pdf.create();
          await pdf.write(await response.arrayBuffer());
          if (await pdf.canPreview({ mimeType: mime })) {
            await pdf.preview({ mimeType: mime, title: "Hand2Mart PDF" });
          } else if (await Sharing.isAvailableAsync()) {
            await Sharing.shareAsync(pdf.uri, { mimeType: mime, UTI: "com.adobe.pdf", dialogTitle: "Open or share PDF" });
          } else {
            throw new Error("This device cannot open the PDF. Download it from Hand2Mart Web.");
          }
          // Android can return before the receiving app reads its content URI.
          setTimeout(() => { if (pdf.exists) pdf.delete(); }, 15 * 60_000);
        } catch (failure) {
          if (pdf.exists) pdf.delete();
          throw failure;
        }
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The attachment could not be opened.");
    } finally {
      setBusy(false);
    }
  };

  const label = !privatePath ? "Open photo" : Platform.OS === "web" ? "Download attachment" : type === "document" ? "Open PDF" : "Open attachment";

  return (
    <View className="gap-1">
      <Button title={customLabel || label} size="sm" variant="secondary" loading={busy} onPress={() => void open()} />
      {error ? <Text accessibilityRole="alert" className="text-red-800 bg-red-50 rounded-lg p-2">{error}</Text> : null}
      {preview ? (
        <Modal visible onRequestClose={() => setPreview(null)} animationType="fade">
          <SafeAreaView className="flex-1 bg-slate-950 p-4">
            {previewError ? <Text accessibilityRole="alert" className="flex-1 text-white">Could not load this photo.</Text> : (
              <Image accessibilityLabel="Chat attachment" source={preview} style={{ flex: 1 }} contentFit="contain" cachePolicy="none" onError={() => setPreviewError(true)} />
            )}
            <Button title="Close attachment" onPress={() => setPreview(null)} />
          </SafeAreaView>
        </Modal>
      ) : null}
    </View>
  );
}
