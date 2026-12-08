import { useLayoutEffect, useRef, useState, type ComponentRef } from "react";
import { type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from "react-native";

export function useChatScroll(conversationId?: string | null) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const followLatest = useRef(true);
  const [awayFromLatest, setAwayFromLatest] = useState(false);

  useLayoutEffect(() => {
    followLatest.current = true;
    setAwayFromLatest(false);
  }, [conversationId]);

  const scrollToLatest = () => {
    if (conversationId && followLatest.current) ref.current?.scrollToEnd({ animated: false });
  };

  return {
    ref,
    awayFromLatest,
    jumpToLatest: () => {
      followLatest.current = true;
      setAwayFromLatest(false);
      ref.current?.scrollToEnd({ animated: true });
    },
    follow: () => { followLatest.current = true; },
    onContentSizeChange: scrollToLatest,
    onViewportLayout: scrollToLatest,
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
      followLatest.current = contentSize.height - layoutMeasurement.height - contentOffset.y <= 48;
      setAwayFromLatest(!followLatest.current);
    },
  };
}
