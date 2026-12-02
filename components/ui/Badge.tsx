import React from "react";
import { Text, View } from "react-native";
import { PulseBeacon } from "@/components/motion/MotionPrimitives";

type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger" | "dark";

const toneClasses: Record<BadgeTone, { wrap: string; text: string }> = {
  neutral: { wrap: "bg-slate-100 border-slate-200", text: "text-slate-700" },
  info: { wrap: "bg-market-light border-market-line", text: "text-market-green" },
  success: { wrap: "bg-emerald-50 border-emerald-200", text: "text-emerald-700" },
  warning: { wrap: "bg-amber-50 border-amber-200", text: "text-amber-800" },
  danger: { wrap: "bg-red-50 border-red-200", text: "text-red-700" },
  dark: { wrap: "bg-slate-900 border-slate-900", text: "text-white" },
};

export const Badge = ({
  label,
  tone = "neutral",
  live = false,
}: {
  label: string;
  tone?: BadgeTone;
  live?: boolean;
}) => {
  const t = toneClasses[tone];
  return (
    <View className={`px-2.5 py-1 rounded-full border flex-row items-center gap-1 ${t.wrap}`}>
      {live ? <PulseBeacon color={tone === "dark" ? "#34D399" : "#EF4444"} size={6} /> : null}
      <Text className={`text-xs font-bold capitalize ${t.text}`}>
        {label}
      </Text>
    </View>
  );
};

export default Badge;
