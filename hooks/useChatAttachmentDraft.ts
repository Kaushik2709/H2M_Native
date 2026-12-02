import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { uploadChatFile, type ChatAttachment, type ChatFile } from "@/services/chat-attachments.service";

const fileTypes = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
} as const;
const acceptedTypes = [...new Set(Object.values(fileTypes)), "image/jpg"];
const maxSize = 5 * 1024 * 1024;

export function useChatAttachmentDraft(scope: string) {
  const [file, setFile] = useState<ChatFile | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const selection = useRef(0);
  const cached = useRef<{ file: ChatFile; attachment: ChatAttachment } | null>(null);

  useEffect(() => {
    setFile(null);
    setPicking(false);
    setError("");
    cached.current = null;
    return () => { selection.current += 1; };
  }, [scope]);

  const clear = () => {
    setFile(null);
    setError("");
    cached.current = null;
  };

  const pick = async () => {
    if (picking) return;
    const request = ++selection.current;
    setPicking(true);
    setError("");
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: acceptedTypes, copyToCacheDirectory: true, base64: false });
      const asset = result.assets?.[0];
      if (!asset) return;
      if (Platform.OS === "web" && asset.file && asset.uri.startsWith("blob:")) URL.revokeObjectURL(asset.uri);
      if (request !== selection.current) return;

      const extension = asset.name.split(".").at(-1)?.toLowerCase();
      const reportedMime = asset.mimeType?.toLowerCase();
      const mimeType = !reportedMime || reportedMime === "application/octet-stream"
        ? fileTypes[extension as keyof typeof fileTypes]
        : reportedMime === "image/jpg" ? "image/jpeg" : reportedMime;
      if (!mimeType || !acceptedTypes.some((type) => type === mimeType)) throw new Error("Choose a JPG, PNG, WebP, or PDF file.");
      if ((asset.size ?? asset.file?.size ?? 0) > maxSize) throw new Error("Attachments must be 5 MB or smaller.");

      setFile({ uri: asset.uri, name: asset.name, mimeType, file: asset.file });
      cached.current = null;
    } catch (failure) {
      if (request === selection.current) setError(failure instanceof Error ? failure.message : "Could not select an attachment.");
    } finally {
      if (request === selection.current) setPicking(false);
    }
  };

  const upload = async (): Promise<ChatAttachment | undefined> => {
    if (!file) return undefined;
    if (cached.current?.file === file) return cached.current.attachment;
    const request = selection.current;
    const kind = file.mimeType === "application/pdf" ? "document" : "image";
    const result = await uploadChatFile(file, kind);
    if (!result.success || !result.data) throw new Error(result.error || "Could not upload the attachment.");
    const attachment: ChatAttachment = { media_url: result.data.url, type: kind };
    if (request === selection.current) cached.current = { file, attachment };
    return attachment;
  };

  return { file, picking, error, clear, pick, upload };
}
