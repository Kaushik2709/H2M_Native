import { Easing, ReduceMotion } from "react-native-reanimated";
export const motion = {
  fast: 160,
  base: 280,
  slow: 520,
  reveal: 900,
  apple: Easing.bezier(0.22, 1, 0.36, 1),
  soft: Easing.bezier(0.65, 0, 0.35, 1),
  spring: { damping: 18, stiffness: 260, reduceMotion: ReduceMotion.System },
};
