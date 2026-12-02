import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { Modal, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NativePressable } from "@/components/ui/NativePressable";
import { Market } from "@/constants/marketplace";

export type MarketIcon = React.ComponentProps<typeof Ionicons>["name"];

export function MarketAction({
  label, onPress, icon, tone = "plain",
}: {
  label: string;
  onPress: () => void;
  icon?: MarketIcon;
  tone?: "plain" | "lime" | "dark";
}) {
  const color = tone === "dark" ? Market.surface : tone === "lime" ? Market.ink : Market.green;

  return (
    <NativePressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
        minHeight: 44,
        paddingHorizontal: tone === "plain" ? 0 : 16,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: tone === "dark" ? Market.forest : tone === "lime" ? Market.lime : "transparent",
        opacity: pressed ? 0.72 : 1,
      })}
    >
      <Text style={{ color, fontSize: 14, fontWeight: "700" }}>{label}</Text>
      {icon ? <Ionicons aria-hidden name={icon} size={17} color={color} /> : null}
    </NativePressable>
  );
}

export function FilterButton({
  icon, label, value, onPress,
}: {
  icon: MarketIcon;
  label: string;
  value?: string;
  onPress: () => void;
}) {
  return (
    <NativePressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 50,
        minWidth: 0,
        paddingHorizontal: 9,
        alignItems: "center",
        flexDirection: "row",
        gap: 6,
        borderWidth: 1,
        borderColor: Market.line,
        borderRadius: 10,
        backgroundColor: pressed ? Market.light : Market.surface,
      })}
    >
      <Ionicons aria-hidden allowFontScaling={false} name={icon} size={18} color={Market.green} />
      <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, color: Market.ink, fontWeight: "600", fontSize: 13 }}>{value || label}</Text>
      <Ionicons aria-hidden allowFontScaling={false} name="chevron-down" size={14} color={Market.muted} />
    </NativePressable>
  );
}

export function ChoiceDialog({
  title, options, selected, onSelect, onClose, notice, onRetry,
}: {
  title: string;
  options: readonly string[];
  selected: string;
  onSelect: (value: string) => void;
  onClose: () => void;
  notice?: string;
  onRetry?: () => void;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const mobile = Platform.OS !== "web" || width < Market.mobileBreakpoint;

  return (
    <Modal transparent animationType={Platform.OS === "web" ? "none" : "fade"} accessibilityLabel={title} onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: mobile ? "flex-end" : "center", padding: mobile ? 0 : 20, backgroundColor: "#112B2180" }}>
        <Pressable onPress={onClose} accessible={false} importantForAccessibility="no" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} />
        <View
          accessibilityViewIsModal
          style={{
            width: "100%", maxWidth: mobile ? 560 : 440, maxHeight: "76%", alignSelf: "center",
            backgroundColor: Market.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18,
            borderBottomLeftRadius: mobile ? 0 : 18, borderBottomRightRadius: mobile ? 0 : 18,
            padding: mobile ? 14 : 18, paddingBottom: mobile ? 14 + insets.bottom : 18,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8, gap: 8 }}>
            <Text accessibilityRole="header" style={{ color: Market.ink, fontWeight: "800", fontSize: 21, flex: 1 }}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close dialog"
              onPress={onClose}
              style={{ width: 44, height: 44, flexShrink: 0, alignItems: "center", justifyContent: "center" }}
            >
              <Ionicons aria-hidden allowFontScaling={false} name="close" size={23} color={Market.ink} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            {options.map((option) => {
              const active = selected === option;
              return (
                <NativePressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityLabel={option}
                  accessibilityState={{ selected: active }}
                  onPress={() => onSelect(option)}
                  style={({ pressed }) => ({
                    minHeight: 44, paddingHorizontal: 12, paddingVertical: 9, flexDirection: "row",
                    alignItems: "center", justifyContent: "space-between", borderRadius: 8, gap: 8,
                    backgroundColor: active || pressed ? Market.light : Market.surface,
                  })}
                >
                  <Text style={{ flex: 1, color: Market.ink, fontWeight: active ? "700" : "500" }}>{option}</Text>
                  {active ? <Ionicons aria-hidden allowFontScaling={false} name="checkmark" size={20} color={Market.green} /> : null}
                </NativePressable>
              );
            })}
            {notice ? <Text accessibilityLiveRegion="polite" style={{ padding: 12, color: Market.muted }}>{notice}</Text> : null}
            {onRetry ? <MarketAction label="Retry" onPress={onRetry} /> : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
