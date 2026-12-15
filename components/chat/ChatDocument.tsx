import { useEffect, useRef, useState } from "react";
import { Linking, Modal, Platform, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { File, Paths } from "expo-file-system";
import { randomUUID } from "expo-crypto";
import * as Sharing from "expo-sharing";
import { Button } from "@/components/ui/Button";
import { ListingPhoto } from "@/components/ui/ListingPhoto";
import { NativePressable } from "@/components/ui/NativePressable";
import { API_BASE } from "@/config/api";
import { authService } from "@/services/auth.service";
import { privateDocumentPath } from "@/utils/listing";

const unavailable = "Document unavailable. Check your access or retry.";

export function ChatDocument({ url, type, label: customLabel, incoming }: { incoming?:boolean;url: string; type?: string; label?: string }) {
  const [preview, setPreview] = useState<string>();
  const [previewError, setPreviewError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const temporary = useRef<File | undefined>(undefined);
  const generation = useRef(0);
  useEffect(() => () => {
    generation.current += 1;
    if (temporary.current?.exists) temporary.current.delete();
  }, [url]);

  let address: URL;
  try {
    address = new URL(url, API_BASE);
    if (!["http:", "https:"].includes(address.protocol) || address.username || address.password) throw new Error();
  } catch {
    return <Text className="text-slate-500">{unavailable}</Text>;
  }
  const privatePath = privateDocumentPath(url);
  const isPrivateRoute = address.pathname.startsWith("/api/chat/documents/");
  const externalLink = !isPrivateRoute && /^https?:\/\//i.test(url);

  const closePreview = () => {
    setPreview(undefined);
    if (temporary.current?.exists) temporary.current.delete();
    temporary.current = undefined;
  };

  const open = async () => {
    if (busy) return;
    setError("");
    setPreviewError(false);
    if (!privatePath) {
      if (isPrivateRoute || type === "document" && !externalLink) {
        setError(unavailable);
      } else if ((customLabel || type === "document") && externalLink) {
        try { await Linking.openURL(address.href); } catch { setError(unavailable); }
      } else setPreview(address.href);
      return;
    }

    const current = generation.current;
    let file: File | undefined;
    setBusy(true);
    try {
      const response = await authService.makeAuthenticatedRequest(privatePath);
      if (!response.ok) throw new Error();
      const mime = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!/^(image\/(jpeg|jpg|png|webp|gif)|application\/pdf)$/.test(mime)) throw new Error();
      const extension = mime === "application/pdf" ? "pdf" : mime.split("/")[1];
      if (Platform.OS === "web") {
        const blob = await response.blob();
        if (current !== generation.current) return;
        const objectUrl = URL.createObjectURL(blob);
        const tab = window.open(objectUrl, "_blank");
        if (tab) tab.opener = null;
        else {
          const anchor = document.createElement("a");
          anchor.href = objectUrl;
          anchor.download = `hand2mart-document.${extension}`;
          anchor.click();
        }
        setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
        return;
      }
      const bytes = await response.arrayBuffer();
      if (current !== generation.current) return;
      file = new File(Paths.cache, `hand2mart-${randomUUID()}.${extension}`);
      file.create();
      await file.write(bytes);
      if (current !== generation.current) return;
      if (mime.startsWith("image/")) {
        temporary.current = file;
        setPreview(file.uri);
        file = undefined;
      } else if (await file.canPreview({ mimeType: mime })) {
        await file.preview({ mimeType: mime, title: "Hand2Mart PDF" });
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: mime, UTI: "com.adobe.pdf", dialogTitle: "Open or share PDF" });
        // Sharing can return before the receiving app reads its content URI.
        const shared = file;
        setTimeout(() => { if (shared.exists) shared.delete(); }, 15 * 60_000);
        file = undefined;
      } else throw new Error();
    } catch {
      if (current === generation.current) setError(unavailable);
    } finally {
      if (file?.exists) file.delete();
      if (current === generation.current) setBusy(false);
    }
  };

  const inlinePhoto = !isPrivateRoute && type === "image" && !customLabel;
  const label = inlinePhoto ? "Open photo" : "Open attachment";

  return <View className="gap-1">
    {inlinePhoto ? (
      <NativePressable accessibilityRole="button" accessibilityLabel={label} onPress={() => void open()}>
        <ListingPhoto uri={address.href} contentFit="contain" style={{ width: 180, maxWidth: "100%", height: 120, borderRadius: 10 }} />
      </NativePressable>
    ) : <Button title={customLabel || label} size="sm" variant={incoming?"soft":"outline"} loading={busy} onPress={() => void open()} />}
    {error ? <Text accessibilityRole="alert" className="text-red-800 bg-red-50 rounded-lg p-2">{error}</Text> : null}
    {preview ? <Modal visible onRequestClose={closePreview} animationType="fade">
      <SafeAreaView className="flex-1 bg-slate-950 p-4">
        {previewError ? <Text accessibilityRole="alert" className="flex-1 text-white">{unavailable}</Text> : (
          <Image accessibilityLabel="Chat attachment" source={{ uri: preview }} style={{ flex: 1 }} contentFit="contain" cachePolicy="none" onError={() => setPreviewError(true)} />
        )}
        <Button title="Close attachment" onPress={closePreview} />
      </SafeAreaView>
    </Modal> : null}
  </View>;
}
