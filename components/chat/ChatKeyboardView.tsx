import { useHeaderHeight } from "expo-router/react-navigation";
import type { PropsWithChildren } from "react";
import { KeyboardAvoidingView, Platform, View, type ViewStyle } from "react-native";

export function ChatKeyboardView({ children, embedded, style }: PropsWithChildren<{ embedded?: boolean; style?: ViewStyle }>) {
  const headerHeight = useHeaderHeight();

  if (embedded || Platform.OS === "web") {
    return <View style={[{ flex: 1 }, style]}>{children}</View>;
  }

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={[{ flex: 1 }, style]}>
      {children}
    </KeyboardAvoidingView>
  );
}
