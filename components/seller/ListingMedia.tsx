import { View, Text } from "react-native";
import { Button } from "@/components/ui/Button";
import { ChatDocument } from "@/components/chat/ChatDocument";
import { ListingPhoto } from "@/components/ui/ListingPhoto";

export function ListingPhotoEditor({ photos, disabled, onAdd, onRemove }: {
  photos: string[]; disabled: boolean; onAdd: () => void; onRemove: (index: number) => void;
}) {
  return <View className="gap-3">
    <View className="flex-row flex-wrap gap-2">
      {photos.map((uri, index) => <View key={`${index}:${uri}`} className="gap-1">
        <ListingPhoto uri={uri} label={`Vehicle photo ${index + 1}`} style={{ width: 108, height: 78, borderRadius: 10 }} />
        <Button title={`Remove photo ${index + 1}`} size="sm" variant="ghost" disabled={disabled} onPress={() => onRemove(index)} />
      </View>)}
    </View>
    <Button title={`Add photos (${photos.length}/10)`} variant="secondary" disabled={disabled || photos.length >= 10} onPress={onAdd} />
  </View>;
}

export function RegistrationAttachment({ url, filename, uploading, disabled, onPick }: {
  url?: string | null; filename?: string; uploading: boolean; disabled?: boolean; onPick: () => void;
}) {
  return <View className="gap-2">
    <Text className="text-sm text-market-muted">JPEG, PNG, WebP or PDF up to 5 MiB. Only you and administrators can open this document.</Text>
    {filename ? <Text className="font-semibold text-market-ink">{filename}</Text> : null}
    {url ? <ChatDocument url={url} label="Open RC" /> : null}
    <Button title={uploading ? "Uploading…" : url ? "Replace RC" : "Attach RC"} variant="secondary" loading={uploading}
      disabled={disabled} onPress={onPick} />
  </View>;
}
