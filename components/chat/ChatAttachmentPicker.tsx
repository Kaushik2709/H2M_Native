import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Market } from "@/constants/marketplace";
import { NativePressable } from "@/components/ui/NativePressable";

type Props = {
  fileName?: string;
  label?: string;
  error: string;
  disabled: boolean;
  picking: boolean;
  onPick: () => void;
  onRemove: () => void;
};

export function ChatAttachmentPicker({ fileName, label = "Attach photo or PDF", error, disabled, picking, onPick, onRemove }: Props) {
  return (
    <View style={styles.container}>
      <NativePressable accessibilityRole="button" accessibilityLabel={label}
        disabled={disabled || picking} onPress={onPick}
        style={({ pressed }) => [styles.pick, (pressed || disabled || picking) && styles.dim]}
      >
        <Ionicons aria-hidden name="attach-outline" color={Market.green} size={19} />
        {picking?<Text style={styles.label}>Selecting…</Text>:null}
      </NativePressable>
      {fileName ? (
        <View style={styles.file}>
          <Text numberOfLines={1} style={styles.fileName}>{fileName}</Text>
          <NativePressable accessibilityRole="button" accessibilityLabel="Remove attachment"
            disabled={disabled || picking} onPress={onRemove} style={styles.remove}
          >
            <Ionicons aria-hidden name="close" color={Market.ink} size={18} />
          </NativePressable>
        </View>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 4, flexShrink: 1, maxWidth: "48%" },
  pick: { minWidth:44, justifyContent:"center",minHeight: 44, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", paddingHorizontal: 8, gap: 4 },
  label: { color: Market.green, fontWeight: "700", fontSize: 13 },
  file: { minHeight: 44, flexDirection: "row", alignItems: "center", backgroundColor: Market.light, borderRadius: 8, paddingLeft: 10 },
  fileName: { flex: 1, minWidth: 0, color: Market.ink },
  remove: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  error: { color: "#991B1B", fontSize: 13 },
  dim: { opacity: 0.6 },
});
