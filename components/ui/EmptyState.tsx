import React from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Market } from "@/constants/marketplace";
import { Button } from "./Button";

export const EmptyState = ({
  title,
  description,
  icon = "albums-outline",
  actionLabel,
  onAction,
}: {
  title: string;
  description?: string;
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  actionLabel?: string;
  onAction?: () => void;
}) => {
  return (
    <View className="bg-white border border-market-line rounded-2xl px-5 py-7 items-center">
      <View className="w-12 h-12 rounded-xl bg-market-light items-center justify-center">
        <Ionicons name={icon} size={24} color={Market.green} />
      </View>
      <Text accessibilityRole="header" className="text-base font-extrabold text-market-ink mt-4 text-center">
        {title}
      </Text>
      {description ? (
        <Text className="text-sm text-market-muted mt-2 text-center leading-5">
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <View className="mt-5">
          <Button title={actionLabel} size="sm" onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
};

export default EmptyState;
