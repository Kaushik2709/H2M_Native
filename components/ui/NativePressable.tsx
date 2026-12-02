/** @jsxImportSource react */
import { Pressable, type PressableProps } from "react-native";

// React Native owns callback styles here. NativeWind's JSX opt-out mutates props.
export function NativePressable(props: PressableProps) {
  return <Pressable {...props} />;
}
