import React from "react";
import { ActivityIndicator, Text, View, StyleSheet, type PressableProps } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Market } from "@/constants/marketplace";
import { ScalePressable } from "@/components/motion/MotionPrimitives";

const outline = "bg-white border border-market-line";
const variants = {
  primary: "bg-market-primary active:bg-market-primary-strong",
  chip: "bg-market-surface2 border border-market-line",
  glow: "bg-market-primary",
  secondary: outline,
  outline,
  wa: "bg-market-wa active:bg-market-wa-strong",
  ghost: "bg-transparent",
  soft: "bg-market-light",
  dark: "bg-market-ink",
  danger: "bg-market-danger",
};
const sizes = { sm: [44, 16, 13, 15], md: [48, 20, 15, 18], lg: [52, 24, 16, 20] };
type Icon = React.ComponentProps<typeof Ionicons>["name"];
export type ButtonProps = PressableProps & {
  title: string;
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  leftIcon?: Icon;
  rightIcon?: Icon;
  loading?: boolean;
};
export function Button({
  title,
  variant = "primary",
  size = "md",
  leftIcon,
  rightIcon,
  loading = false,
  disabled,
  ...props
}: ButtonProps) {
  const inactive = Boolean(loading || disabled);
  const [minHeight, paddingHorizontal, fontSize, icon] = sizes[size];
  const green = variant === "wa";
  const color =
    variant === "chip" || variant === "outline" || variant === "secondary"
      ? Market.ink
      : variant === "soft"
        ? Market.accentInk
        : variant === "ghost"
          ? Market.primary
          : Market.surface;
  const fill = green && size === "sm" ? "bg-market-wa-strong" : variants[variant];
  return (
    <ScalePressable
      accessibilityLabel={title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      {...props}
      disabled={inactive}
      scaleTo={0.97}
      style={{
        borderRadius: 999,
        opacity: inactive ? 0.5 : 1,
        boxShadow:
          variant === "glow" && !inactive
            ? "0 0 0 1px rgba(36,99,235,.22), 0 10px 28px -10px rgba(36,99,235,.62)"
            : undefined,
      }}
      className={`rounded-full overflow-hidden items-center justify-center ${fill}`}
    >
      {variant === "glow" && (
        <LinearGradient
          colors={[Market.primary, Market.primaryStrong]}
          style={[
            StyleSheet.absoluteFill,
            { borderTopWidth: 1, borderTopColor: "rgba(255,255,255,.24)", borderRadius: 999 },
          ]}
        />
      )}
      <View
        style={{
          minHeight,
          paddingHorizontal,
          paddingVertical: 7,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 7,
          maxWidth: "100%",
        }}
      >
        {loading ? (
          <ActivityIndicator color={color} />
        ) : (
          <>
            {leftIcon && <Ionicons name={leftIcon} size={icon} color={color} />}
            <Text
              style={{
                fontFamily: green ? "Inter_700Bold" : "Inter_600SemiBold",
                color,
                fontSize: green && size !== "sm" ? 16 : fontSize,
                textAlign: "center",
                flexShrink: 1,
              }}
            >
              {title}
            </Text>
            {rightIcon && <Ionicons name={rightIcon} size={icon} color={color} />}
          </>
        )}
      </View>
    </ScalePressable>
  );
}
export default Button;
