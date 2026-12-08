import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { uploadChatFile, type ChatFile } from "./chat-attachments.service";
import { privateDocumentPath } from "@/utils/listing";

export const photoTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
export const rcTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const maxBytes = 5 * 1024 * 1024;

const mimeByExtension: Record<string, string> = {
  jpeg: "image/jpeg", jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf",
};

export function releaseListingFile(uri: string) {
  if (Platform.OS === "web" && uri.startsWith("blob:")) URL.revokeObjectURL(uri);
}

export async function pickListingFiles(types: string[], multiple: boolean, remaining = 1) {
  const result = await DocumentPicker.getDocumentAsync({ type: types, multiple, copyToCacheDirectory: true });
  const files: ChatFile[] = [];
  const errors: string[] = [];
  if (result.canceled) return { files, errors };
  if (result.assets.length > remaining) {
    result.assets.forEach((asset) => releaseListingFile(asset.uri));
    return { files, errors: ["Choose at most 10 vehicle photos in total."] };
  }
  for (const asset of result.assets) {
    const reported = asset.mimeType?.toLowerCase();
    const mimeType = !reported || reported === "application/octet-stream"
      ? mimeByExtension[asset.name.split(".").pop()?.toLowerCase() || ""] : reported;
    try {
      const size = asset.size ?? asset.file?.size ??
        (Platform.OS === "web" ? (await (await fetch(asset.uri)).blob()).size : new File(asset.uri).size);
      if (!types.includes(mimeType) || !size || size > maxBytes) throw new Error();
      files.push({ name: asset.name, uri: asset.uri, mimeType, file: asset.file });
    } catch {
      releaseListingFile(asset.uri);
      errors.push(`${asset.name}: choose an allowed file type up to 5 MiB.`);
    }
  }
  return { files, errors };
}

export async function uploadRegistration(file: ChatFile) {
  const result = await uploadChatFile(file, "document");
  const url = result.data?.url;
  if (!url || !result.success) throw new Error(result.error || "Could not upload the registration certificate.");
  if (!privateDocumentPath(url)) throw new Error("The upload did not return a private registration certificate.");
  return url;
}
