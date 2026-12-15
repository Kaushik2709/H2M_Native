import { LinearGradient } from "expo-linear-gradient";
import {motion} from "@/constants/motion";
import React, { useEffect } from "react";
import {
  Platform,
  Pressable,
  Text,
  useWindowDimensions,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Market } from "@/constants/marketplace";
import { triggerHaptic } from "@/utils/formatters";


const SPRING_CONFIG = { ...motion.spring, mass: 0.8 };

/**
 * Tactile spring pressable with optional haptic feedback
 */
export const ScalePressable: React.FC<
  PressableProps & {
    children: React.ReactNode;
    scaleTo?: number;
    haptic?: boolean;
    className?: string;
    style?: StyleProp<ViewStyle>;
  }
> = ({
  children,
  scaleTo = 0.968,
  haptic = true,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  className,
  style,
  ...rest
}) => {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        accessibilityRole="button"
        {...rest}
        disabled={disabled}
        className={className}
        onPressIn={(e) => {
          if (!disabled) {
            scale.set(withSpring(scaleTo, SPRING_CONFIG));
          }
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          scale.set(withSpring(1, SPRING_CONFIG));
          onPressOut?.(e);
        }}
        onPress={(e) => {
          if (!disabled && haptic) {
            triggerHaptic("light");
          }
          onPress?.(e);
        }}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
};

/**
 * Smooth staggered entrance animation (opacity + upward slide)
 */
export const FadeInSlide: React.FC<{
  children: React.ReactNode;
  index?: number;
  delayMs?: number;
  offsetY?: number;
  duration?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}> = ({
  children,
  index = 0,
  delayMs = 60,
  offsetY = 12,
  duration = 450,
  className,
  style,
}) => {
  const progress = useSharedValue(0);

  useEffect(() => {
    const delay = Math.min(index * delayMs, 360);
    progress.value = withDelay(
      delay,
      withTiming(1, {
        duration,
        easing: motion.apple, reduceMotion: ReduceMotion.System,
      })
    );
  }, [index, delayMs, duration, progress]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      {
        translateY: interpolate(progress.value, [0, 1], [offsetY, 0]),
      },
    ],
  }));

  return (
    <Animated.View style={animStyle}>
      <View className={className} style={style}>{children}</View>
    </Animated.View>
  );
};

/**
 * Live breathing beacon dot with subtle expanding pulse halo
 */
export const PulseBeacon: React.FC<{
  color?: string;
  size?: number;
}> = ({ color = "#EF4444", size = 8 }) => {
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2000, easing: Easing.out(Easing.ease) }),
        withTiming(0, { duration: 0 })
      ),
      -1,
      false
    );
  }, [pulse]);

  const haloStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 0.7, 1], [0.65, 0.15, 0]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [1, 2.5]) }],
  }));

  return (
    <View
      style={{
        width: size * 2.2,
        height: size * 2.2,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Animated.View
        style={[
          haloStyle,
          {
            position: "absolute",
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
          },
        ]}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
};

/**
 * Smooth animated progress bar (0 to 100%)
 */
export const AnimatedProgressBar: React.FC<{
  percentage: number;
  height?: number;
  trackColor?: string;
  fillColor?: string;
}> = ({
  percentage,
  height = 6,
  trackColor = "#E2E8F0",
  fillColor = "#0F1729",
}) => {
  const clamped = Math.max(0, Math.min(100, percentage));
  const widthPct = useSharedValue(clamped);

  useEffect(() => {
    widthPct.value = withTiming(clamped, {
      duration: 450,
      easing: motion.apple, reduceMotion: ReduceMotion.System,
    });
  }, [clamped, widthPct]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${widthPct.value}%`,
  }));

  return (
    <View
      style={{
        height,
        backgroundColor: trackColor,
        borderRadius: height / 2,
        overflow: "hidden",
      }}
    >
      <Animated.View
        style={[
          fillStyle,
          {
            height,
            backgroundColor: fillColor,
            borderRadius: height / 2,
          },
        ]}
      />
    </View>
  );
};

/**
 * Animated shimmer skeleton block
 */
export const ShimmerBlock: React.FC<{
  width?: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}> = ({ width = "100%", height, borderRadius = 12, style }) => {
  const progress = useSharedValue(0);
  useEffect(()=>{
    progress.value=withRepeat(withTiming(1,{duration:1600,easing:Easing.linear,reduceMotion:ReduceMotion.System}),-1,false);
  },[progress]);
  const sweep=useAnimatedStyle(()=>({transform:[{translateX:((progress.value*200-100)+"%") as `${number}%`}]}));
  return <View style={[{width,height,borderRadius,backgroundColor:Market.surface3,overflow:"hidden"},style]}>
    <Animated.View style={[{flex:1},sweep]}>
      <LinearGradient colors={["#ffffff00","#ffffffaa","#ffffff00"]} start={{x:0,y:0}} end={{x:1,y:0}} style={{flex:1}}/>
    </Animated.View>
  </View>;
};

/**
 * Premium skeleton placeholder matching VehicleCard proportions
 */
export const VehicleCardSkeleton: React.FC = () => (
  <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="bg-white rounded-2xl border border-market-line overflow-hidden">
    <View style={{ aspectRatio: 1.8, backgroundColor: Market.light }} />
    <View className="p-4 gap-3">
      <ShimmerBlock width="72%" height={19} borderRadius={5} />
      <ShimmerBlock width="42%" height={13} borderRadius={5} />
      <ShimmerBlock width="86%" height={13} borderRadius={5} />
      <ShimmerBlock width={82} height={21} borderRadius={5} />
    </View>
  </View>
);

/**
 * Animated sliding pill segmented control
 */
export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  badge?: number;
}

export function AnimatedSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  dark = false,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  dark?: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  const mobile = Platform.OS !== "web" || width < Market.mobileBreakpoint;
  const stacked = mobile && fontScale > 1.4 && options.length >= 3;
  const [containerWidth, setContainerWidth] = React.useState(0);
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const translateX = useSharedValue(0);
  const segmentWidth = !mobile && options.length ? Math.max(0, containerWidth - 8) / options.length : 0;

  useEffect(() => {
    if (segmentWidth > 0) {
      translateX.value = withTiming(activeIndex * segmentWidth, {
        duration: 200,
        easing: motion.apple,
        reduceMotion: ReduceMotion.System,
      });
    }
  }, [activeIndex, segmentWidth, translateX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: Math.min(Math.max(0, options.length - 1) * segmentWidth, Math.max(0, translateX.value)) }],
    width: segmentWidth,
  }));

  return (
    <View
      testID="segmented-control"
      onLayout={mobile ? undefined : (event) => setContainerWidth(event.nativeEvent.layout.width)}
      style={mobile ? { gap: 4, alignItems: "stretch", flexDirection: stacked ? "column" : "row" } : undefined}
      className={`flex-row items-center overflow-hidden rounded-2xl p-1 relative ${
        dark ? "bg-slate-800" : "bg-market-light border border-market-line"
      }`}
    >
      {segmentWidth > 0 && (
        <Animated.View
          testID="segment-indicator"
          pointerEvents="none"
          style={[
            indicatorStyle,
            {
              position: "absolute",
              top: 4,
              bottom: 4,
              left: 4,
              borderRadius: 12,
              backgroundColor: dark ? "#2463EB" : Market.surface,
              shadowColor: "#0F1729",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.08,
              shadowRadius: 6,
              elevation: 2,
            },
          ]}
        />
      )}
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="button"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected: isActive }}
            aria-pressed={isActive}
            onPress={() => {
              triggerHaptic("light");
              onChange(opt.value);
            }}
            className="flex-1 min-h-[44px] py-2.5 px-1 items-center justify-center flex-row"
            style={mobile ? {
              flex: stacked ? undefined : 1,
              minWidth: 0,
              borderRadius: 10,
              backgroundColor: isActive ? (dark ? "#2463EB" : Market.ink) : "transparent",
            } : { zIndex: 1 }}
          >
            <Text
              numberOfLines={mobile ? undefined : 1}
              style={mobile ? { textAlign: "center", flexShrink: 1, color: isActive ? Market.surface : dark ? "#CBD5E1" : Market.muted } : undefined}
              className={`text-xs font-bold tracking-wide ${
                dark
                  ? isActive
                    ? "text-white"
                    : "text-slate-400"
                  : isActive
                    ? "text-market-green"
                    : "text-market-muted"
              }`}
            >
              {opt.label}
              {typeof opt.badge === "number" && opt.badge > 0 ? ` (${opt.badge})` : ""}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
