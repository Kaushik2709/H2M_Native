import { Platform } from "react-native";
import type { ApiResponse } from "@/types";
import { authService } from "./auth.service";

export type ChatFile = {
  uri: string;
  name: string;
  mimeType: string;
  file?: File;
};

export type ChatAttachment = { media_url: string; type: string };

export async function uploadChatFile(asset: ChatFile, kind: "image" | "document"): Promise<ApiResponse<{ url: string }>> {
  try {
    const body = new FormData();
    if (kind === "document") body.append("kind", kind);

    if (Platform.OS === "web") {
      let file: Blob | undefined = asset.file;
      if (!file) {
        const source = await fetch(asset.uri);
        if (!source.ok) return { success: false, error: "Could not read the selected file." };
        file = await source.blob();
      } else if (file.type !== asset.mimeType) {
        file = file.slice(0, file.size, asset.mimeType);
      }
      body.append("image", file, asset.name);
    } else {
      body.append("image", { uri: asset.uri, name: asset.name, type: asset.mimeType } as unknown as Blob);
    }

    const response = await authService.makeAuthenticatedRequest("/api/chat/photo", { method: "POST", body });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.success || typeof payload.data?.url !== "string" || !payload.data.url) {
      return {
        success: false,
        error: response.status === 413 ? "Choose a file smaller than 5 MB." : payload?.error || "Could not upload the attachment.",
      };
    }
    return { success: true, data: { url: payload.data.url } };
  } catch {
    return { success: false, error: "Could not upload the attachment. Please try again." };
  }
}
