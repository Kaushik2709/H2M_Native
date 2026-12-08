import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { uploadRegistration } from "@/services/listing-media";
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
  const [files, setFiles] = useState<ChatFile[]>([]);
  const file = files[0];
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const selection = useRef(0);
  const cached = useRef(new WeakMap<ChatFile, ChatAttachment>());

  useEffect(() => {
    setFiles([]);
    setPicking(false);
    setError("");
    cached.current = new WeakMap();
    return () => { selection.current += 1; };
  }, [scope]);

  const clear = () => {
    setFiles([]);
    setError("");
    cached.current = new WeakMap();
  };

  const consume = (sent: ChatFile) => {
    cached.current.delete(sent);
    setFiles((remaining) => remaining.filter((item) => item !== sent));
  };

  const pick = async ({ imagesOnly = false, multiple = true } = {}) => {
    if (picking) return false;
    const request = ++selection.current;
    setPicking(true);
    setError("");
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: imagesOnly ? acceptedTypes.filter((type) => type.startsWith("image/")) : acceptedTypes, copyToCacheDirectory: true, base64: false, multiple });
      if (!result.assets?.length) return false;
      if (Platform.OS === "web") {
        for (const asset of result.assets) if (asset.file && asset.uri.startsWith("blob:")) URL.revokeObjectURL(asset.uri);
      }
      if (request !== selection.current) return false;

      const picked = result.assets.map((asset) => {
        const extension = asset.name.split(".").at(-1)?.toLowerCase();
        const reported = asset.mimeType?.toLowerCase();
        const mimeType = !reported || reported === "application/octet-stream"
          ? fileTypes[extension as keyof typeof fileTypes]
          : reported === "image/jpg" ? "image/jpeg" : reported;
        if (imagesOnly && mimeType === "application/pdf") throw new Error("Choose a JPEG, PNG or WebP photo.");
        if (!mimeType || !acceptedTypes.some((type) => type === mimeType)) throw new Error("Choose a JPG, PNG, WebP, or PDF file.");
        const size = asset.size ?? asset.file?.size;
        if (size === 0) throw new Error(`${asset.name} is empty.`);
        if (size != null && size > maxSize) throw new Error("Attachments must be 5 MB or smaller.");
        return { uri: asset.uri, name: asset.name, mimeType, file: asset.file };
      });
      setFiles(picked);
      cached.current = new WeakMap();
      return true;
    } catch (failure) {
      if (request === selection.current) setError(failure instanceof Error ? failure.message : "Could not select an attachment.");
      return false;
    } finally {
      if (request === selection.current) setPicking(false);
    }
  };

  const upload = async (selected: ChatFile, privateDocument: boolean): Promise<ChatAttachment> => {
    const known = cached.current.get(selected);
    const kind = privateDocument || selected.mimeType === "application/pdf" ? "document" : "image";
    if (known?.type === kind) return known;
    const request = selection.current;
    const result = kind === "document" ? { success: true, data: { url: await uploadRegistration(selected) }, error: undefined }
      : await uploadChatFile(selected, kind);
    if (!result.success || !result.data) throw new Error(result.error || "Could not upload the attachment.");
    const attachment: ChatAttachment = { media_url: result.data.url, type: kind };
    if (request === selection.current) cached.current.set(selected, attachment);
    return attachment;
  };

  return { file, files, picking, error, clear, consume, pick, upload };
}
