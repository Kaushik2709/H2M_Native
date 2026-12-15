import { createContext, useEffect, useRef } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Polygon } from "react-native-svg";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withDelay,
  Easing,
  ReduceMotion,
  type SharedValue,
} from "react-native-reanimated";
import { Market } from "@/constants/marketplace";
import { motion } from "@/constants/motion";
import { BrandSymbol } from "@/components/ui/Hand2MartWordmark";

export const IntroActive = createContext(false);
const words = ["Chat.", "Catalog.", "Compare.", "Close."];
const corners = ["0,0 100,0", "100,0 100,100", "100,100 0,100", "0,100 0,0"];
const exitEase = Easing.bezier(0.7, 0, 0.2, 1);
function Panel({ index, skip }: { index: number; skip: SharedValue<number> }) {
  const { width, height } = useWindowDimensions();
  const side = index % 2 === 1;
  const x = [0, 1, 0, -1][index],
    y = [-1, 0, 1, 0][index];
  const entry = useSharedValue(side ? 1 : 0);
  const word = useSharedValue(0);
  const exit = useSharedValue(0);
  useEffect(() => {
    const timing = { easing: motion.apple, reduceMotion: ReduceMotion.System };
    entry.value = withTiming(0, { ...timing, duration: 300 });
    word.value = withDelay(300 + 250 * index, withTiming(1, { ...timing, duration: 900 }));
    exit.value = withDelay(2500 + 90 * index, withTiming(1, { ...timing, easing: exitEase, duration: 1400 }));
  }, [index, entry, word, exit]);
  const panel = useAnimatedStyle(() => {
    const distance = entry.value + Math.max(exit.value, skip.value);
    return { transform: [{ translateX: x * width * distance }, { translateY: y * height * distance }] };
  });
  const label = useAnimatedStyle(() => ({
    opacity: word.value,
    transform: [
      { translateX: x * (width * 0.37 + 40 * (1 - word.value)) },
      { translateY: y * (height * 0.33 + 40 * (1 - word.value)) },
      { rotate: width < 768 ? x * 90 + "deg" : "0deg" },
    ],
  }));
  const fontSize = Math.max(30, Math.min(84, width * 0.056));
  return (
    <Animated.View style={[styles.layer, panel]}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
      >
        <Polygon
          points={corners[index] + " 50,50"}
          fill={side ? Market.primary : Market.ink}
          stroke={side ? Market.primary : Market.ink}
          strokeWidth={0.18}
        />
      </Svg>
      <Animated.Text
        allowFontScaling={false}
        style={[
          {
            fontSize,
            letterSpacing: -fontSize * 0.05,
            color: "#F1F4F9",
            fontFamily: "InterTight_600SemiBold",
          },
          label,
        ]}
      >
        {words[index]}
      </Animated.Text>
    </Animated.View>
  );
}

export function OpeningIntro({ onFinish }: { onFinish: () => void }) {
  const skip = useSharedValue(0),
    disc = useSharedValue(1);
  const start = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    start.current = Date.now();
    disc.value = withDelay(
      2250,
      withTiming(0, { duration: 450, easing: motion.apple, reduceMotion: ReduceMotion.System }),
    );
    timer.current = setTimeout(onFinish, 4170);
    return () => clearTimeout(timer.current);
  }, [onFinish, disc]);
  const hide = () => {
    if (!start.current || Date.now() - start.current >= 2400) return;
    start.current = 0;
    clearTimeout(timer.current);
    disc.set(withTiming(0, { duration: 200, reduceMotion: ReduceMotion.System }));
    skip.set(withTiming(1, { duration: 700, easing: exitEase, reduceMotion: ReduceMotion.System }));
    timer.current = setTimeout(onFinish, 700);
  };
  const discStyle = useAnimatedStyle(() => ({ opacity: disc.value, transform: [{ scale: disc.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Skip introduction"
      onPress={hide}
      style={[styles.layer, { zIndex: 9999 }]}
      pointerEvents="box-only"
    >
      {words.map((word, index) => (
        <Panel key={word} index={index} skip={skip} />
      ))}
      <Animated.View style={[styles.disc, discStyle]}>
        <View>
          <BrandSymbol size={46} tone="dark" />
        </View>
      </Animated.View>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  disc: {
    height: 92,
    width: 92,
    backgroundColor: Market.ink,
    borderRadius: 46,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#ffffff22",
    borderWidth: 1,
  },
});
