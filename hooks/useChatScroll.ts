import { useLayoutEffect, useRef, type ComponentRef } from "react";
import { type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from "react-native";

export function useChatScroll(conversationId?: string | null) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const followLatest = useRef(true);

  useLayoutEffect(() => {
    followLatest.current = true;
  }, [conversationId]);

  return {
    ref,
    follow: () => { followLatest.current = true; },
    onContentSizeChange: () => {
      if (conversationId && followLatest.current) ref.current?.scrollToEnd({ animated: false });
    },
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
      followLatest.current = contentSize.height - layoutMeasurement.height - contentOffset.y <= 48;
    },
  };
}
