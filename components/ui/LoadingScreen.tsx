import {Market} from "@/constants/marketplace";
import React from "react";
import { ActivityIndicator, Text, View } from "react-native";

export const LoadingScreen = ({
  title = "Loading",
  subtitle,
  dark = false,
}: {
  title?: string;
  subtitle?: string;
  dark?: boolean;
}) => {
  return (
    <View
      className={`flex-1 items-center justify-center px-6 ${
        dark ? "bg-slate-950" : "bg-market-canvas"
      }`}
    >
      <View
        className={`w-16 h-16 rounded-3xl items-center justify-center mb-4 ${
          dark ? "bg-slate-900 border border-slate-800" : "bg-white border border-slate-100"
        }`}
      >
        <ActivityIndicator size="large" color={Market.primary} />
      </View>
      <Text className={`text-lg font-extrabold ${dark ? "text-white" : "text-slate-900"}`}>
        {title}
      </Text>
      {subtitle ? (
        <Text className={`text-sm mt-1 text-center ${dark ? "text-slate-400" : "text-slate-500"}`}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
};

export default LoadingScreen;
