import React, { useState } from "react";
import { Text, TextInput, View, type TextInputProps } from "react-native";
import { Market } from "@/constants/marketplace";
import { Colors } from "@/constants/theme";

export type InputProps = TextInputProps & {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
  leftAdornment?: React.ReactNode;
};

export const Input: React.FC<InputProps> = ({
  label,
  hint,
  error,
  containerClassName = "",
  leftAdornment,
  ...props
}) => {
  const [focused, setFocused] = useState(false);
  const borderColor = error
    ? Colors.error[400]
    : focused
      ? Market.green
      : Market.line;

  return (
    <View className={containerClassName}>
      {label ? (
        <Text className="text-sm font-semibold text-market-ink mb-1.5">
          {label}
        </Text>
      ) : null}
      <View
        className="bg-white rounded-xl border px-3 min-h-[48px] flex-row items-center"
        style={{ borderColor }}
      >
        {leftAdornment ? <View className="mr-2.5">{leftAdornment}</View> : null}
        <TextInput
          {...props}
          accessibilityLabel={props.accessibilityLabel || label}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          className="flex-1 text-sm font-medium text-slate-900"
          placeholderTextColor={props.placeholderTextColor ?? Market.muted}
        />
      </View>
      {error ? (
        <Text className="text-xs text-red-600 mt-1.5">{error}</Text>
      ) : hint ? (
        <Text className="text-xs text-market-muted mt-1.5">{hint}</Text>
      ) : null}
    </View>
  );
};

export default Input;
