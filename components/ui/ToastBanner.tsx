import React, { createContext, useCallback, useEffect, useContext, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { triggerHaptic } from "@/utils/formatters";

type ToastTone = "success" | "error" | "info" | "warning";

interface ToastPayload {
  id: number;
  title: string;
  message?: string;
  tone: ToastTone;
  action?: () => void;
}

interface ToastContextType {
  showToast: (title: string, message?: string, tone?: ToastTone, action?: () => void) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: (_title: string, _message?: string, _tone?: ToastTone) => {},
    };
  }
  return ctx;
};

const TONE_META: Record<
  ToastTone,
  { bg: string; border: string; icon: React.ComponentProps<typeof Ionicons>["name"]; color: string }
> = {
  success: {
    bg: "#064E3B",
    border: "#10B981",
    icon: "checkmark-circle",
    color: "#34D399",
  },
  error: {
    bg: "#7F1D1D",
    border: "#EF4444",
    icon: "alert-circle",
    color: "#FCA5A5",
  },
  warning: {
    bg: "#78350F",
    border: "#F59E0B",
    icon: "warning",
    color: "#FCD34D",
  },
  info: {
    bg: "#0F1729",
    border: "#2463EB",
    icon: "information-circle",
    color: "#92C2FC",
  },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  const translateY = useSharedValue(-120);
  const opacity = useSharedValue(0);

  const hideToast = useCallback(() => {
    opacity.value = withTiming(0, { duration: 180 });
    translateY.value = withTiming(-120, { duration: 220, easing: Easing.in(Easing.ease) });
    setTimeout(() => setToast(null), 230);
  }, [opacity, translateY]);

  const showToast = useCallback(
    (title: string, message?: string, tone: ToastTone = "info", action?: () => void) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (tone === "success") triggerHaptic("success");
      else if (tone === "error") triggerHaptic("error");
      else triggerHaptic("light");

      setToast({ id: Date.now(), title, message, tone, action });
      translateY.value = withSpring(0, { damping: 18, stiffness: 220 });
      opacity.value = withTiming(1, { duration: 200 });

      timerRef.current = setTimeout(() => {
        hideToast();
      }, action ? 6500 : 3200);
    },
    [hideToast, opacity, translateY]
  );

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  const meta = toast ? TONE_META[toast.tone] : TONE_META.info;

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="box-none"
          style={[
            animStyle,
            {
              position: "absolute",
              top: Math.max(insets.top + 10, 18),
              left: 16,
              right: 16,
              zIndex: 9999,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={toast.action ? "Open conversation" : "Dismiss notification"}
            onPress={() => { hideToast(); toast.action?.(); }}
            style={{
              backgroundColor: meta.bg,
              borderLeftWidth: 4,
              borderLeftColor: meta.border,
              borderRadius: 16,
              paddingVertical: 12,
              paddingHorizontal: 14,
              flexDirection: "row",
              alignItems: "center",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.22,
              shadowRadius: 14,
              elevation: 10,
            }}
          >
            <Ionicons name={meta.icon} size={22} color={meta.color} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text className="text-white font-bold text-sm">{toast.title}</Text>
              {toast.message ? (
                <Text className="text-slate-200 text-xs mt-0.5 leading-4">
                  {toast.message}
                </Text>
              ) : null}
            </View>
            <Ionicons name={toast.action ? "arrow-forward" : "close"} size={16} color="#94A3B8" />
          </Pressable>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
};
