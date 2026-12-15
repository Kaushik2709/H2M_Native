import React from "react";
import {
  View,
  Modal,
  ScrollView,
  Pressable,
  Text,
  useWindowDimensions,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, { FadeInUp, FadeInDown, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Market } from "@/constants/marketplace";
import { motion } from "@/constants/motion";

export function Sheet({
  title,
  icon,
  children,
  onClose,
  badge,
  center = false,
}: React.PropsWithChildren<{
  title: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  onClose?: () => void;
  badge?: string;
  center?: boolean;
}>) {
  const wide = useWindowDimensions().width >= 640 || center;
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent visible statusBarTranslucent onRequestClose={() => onClose?.()}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: wide ? "center" : "flex-end",
          backgroundColor: center ? "rgba(0,0,0,.78)" : "rgba(15,23,41,.4)",
          paddingTop: insets.top,
          paddingBottom: wide ? insets.bottom : 0,
        }}
      >
        <Pressable accessible={false} className="absolute inset-0" onPress={onClose} />
        <Animated.View
          accessibilityViewIsModal
          entering={(wide ? FadeInUp : FadeInDown)
            .duration(motion.base)
            .easing(motion.apple)
            .reduceMotion(ReduceMotion.System)}
          style={{
            backgroundColor: Market.canvas,
            width: "100%",
            maxWidth: 520,
            maxHeight: "94%",
            overflow: "hidden",
            paddingBottom: wide ? 0 : insets.bottom,
            borderRadius: wide ? 20 : 0,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
          }}
        >
          <ScrollView
            style={{ flexShrink: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 22, gap: 14 }}
          >
            <View className="flex-row items-center gap-2">
              <Ionicons name={icon} size={21} color={Market.primary} />
              <Text
                accessibilityRole="header"
                style={{
                  flexShrink: 1,
                  fontFamily: "InterTight_600SemiBold",
                  fontSize: 19,
                  letterSpacing: -0.8,
                  color: Market.ink,
                }}
              >
                {title}
              </Text>
              {badge && (
                <Text className="text-market-accent-ink bg-market-light rounded-full px-2 py-1 font-bold text-xs">
                  {badge}
                </Text>
              )}
              {onClose && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  hitSlop={11}
                  onPress={onClose}
                  style={{ marginLeft: "auto", padding: 4 }}
                >
                  <Ionicons name="close" size={18} />
                </Pressable>
              )}
            </View>
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function CheckRow({
  checked,
  onChange,
  label,
  square = false,
  detail,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  square?: boolean;
  detail?: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={{ minHeight: 44, paddingVertical: 8, flexDirection: "row", gap: 10 }}
    >
      <View
        style={{
          marginTop: 3,
          width: 17,
          height: 17,
          borderRadius: square ? 3 : 10,
          backgroundColor: checked ? Market.primary : "transparent",
          borderWidth: 1,
          borderColor: checked ? Market.primary : Market.muted,
        }}
      >
        {checked && <Ionicons name="checkmark" size={15} color="white" />}
      </View>
      <View style={{ flex: 1 }}>
        <Text className="font-sans text-market-ink leading-6">{label}</Text>
        {!!detail && <Text className="text-sm leading-5 text-market-muted">{detail}</Text>}
      </View>
    </Pressable>
  );
}
