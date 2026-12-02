import React from "react";
import {
  ActivityIndicator,
  Text,
  View,
  type PressableProps,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Market } from "@/constants/marketplace";
import { ScalePressable } from "@/components/motion/MotionPrimitives";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "dark";
type ButtonSize = "sm" | "md" | "lg";

export type ButtonProps = PressableProps & {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: React.ComponentProps<typeof Ionicons>["name"];
  rightIcon?: React.ComponentProps<typeof Ionicons>["name"];
  loading?: boolean;
};

const variantClasses: Record<
  ButtonVariant,
  { container: string; text: string; spinner: string; icon: string }
> = {
  primary: {
    container: "bg-market-green border border-market-green",
    text: "text-white",
    spinner: "#FFFFFF",
    icon: "#FFFFFF",
  },
  dark: {
    container: "bg-market-forest border border-market-forest",
    text: "text-white",
    spinner: "#FFFFFF",
    icon: "#FFFFFF",
  },
  secondary: {
    container: "bg-white border border-market-line",
    text: "text-market-ink",
    spinner: Market.ink,
    icon: Market.ink,
  },
  ghost: {
    container: "bg-transparent border border-transparent",
    text: "text-market-green",
    spinner: Market.green,
    icon: Market.green,
  },
  danger: {
    container: "bg-red-600 border border-red-600",
    text: "text-white",
    spinner: "#FFFFFF",
    icon: "#FFFFFF",
  },
};

const sizeClasses: Record<
  ButtonSize,
  { container: string; text: string; icon: number }
> = {
  sm: { container: "px-4 py-2.5 rounded-xl min-h-[44px]", text: "text-xs", icon: 15 },
  md: { container: "px-5 py-3.5 rounded-xl", text: "text-sm", icon: 18 },
  lg: { container: "px-6 py-4 rounded-xl", text: "text-base", icon: 20 },
};

export const Button: React.FC<ButtonProps> = ({
  title,
  variant = "primary",
  size = "md",
  leftIcon,
  rightIcon,
  loading = false,
  disabled,
  ...props
}) => {
  const v = variantClasses[variant];
  const s = sizeClasses[size];
  const isDisabled = Boolean(disabled || loading);

  return (
    <ScalePressable
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      {...props}
      disabled={isDisabled}
      scaleTo={0.97}
      className={`flex-row items-center justify-center ${v.container} ${s.container} ${
        isDisabled ? "opacity-60" : ""
      }`}
    >
      {loading ? (
        <ActivityIndicator color={v.spinner} size="small" />
      ) : (
        <View className="flex-row items-center" style={{ gap: 8, flexShrink: 1 }}>
          {leftIcon ? <Ionicons name={leftIcon} size={s.icon} color={v.icon} /> : null}
          <Text className={`${v.text} ${s.text} font-bold flex-shrink text-center`}>{title}</Text>
          {rightIcon ? <Ionicons name={rightIcon} size={s.icon} color={v.icon} /> : null}
        </View>
      )}
    </ScalePressable>
  );
};

export default Button;
