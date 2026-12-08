import React, { useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Market } from "@/constants/marketplace";
import { NativePressable } from "@/components/ui/NativePressable";
import { ListingPhoto } from "./ListingPhoto";

type GalleryProps = {
  images?: string[];
  width: number;
  children: React.ReactNode;
};

export function ListingGallery({ images, width, children }: GalleryProps) {
  const gallery = images?.filter((uri) => typeof uri === "string" && uri.trim()) || [];
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [active, setActive] = useState(0);
  const current = Math.max(0, Math.min(active, gallery.length - 1));
  const previousWidth = useRef(width);
  const height = Math.min(width >= 720 ? 480 : 340, Math.round(width * 0.75));

  return (
    <View style={{ backgroundColor: Market.light }}>
      {gallery.length > 0 ? (
        <>
          <ScrollView
            ref={scroll}
            style={{ width }}
            horizontal pagingEnabled showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onContentSizeChange={() => {
              if (previousWidth.current === width) return;
              previousWidth.current = width;
              scroll.current?.scrollTo({ x: current * width, animated: false });
            }}
            onScroll={({ nativeEvent }) => {
              if (previousWidth.current !== width || Math.abs(nativeEvent.layoutMeasurement.width - width) > 1) return;
              setActive(Math.round(nativeEvent.contentOffset.x / width));
            }}
          >
            {gallery.map((uri, index) => (
              <ListingPhoto key={`${uri}-${index}`} uri={uri.trim()} contentFit="contain"
                label={index === current ? `Vehicle photo ${index + 1} of ${gallery.length}` : undefined}
                style={{ width, height, backgroundColor: Market.hero }} />
            ))}
          </ScrollView>
          <LinearGradient colors={["#112B2177", "transparent"]} pointerEvents="none"
            style={{ position: "absolute", top: 0, left: 0, right: 0, height: 86 }} />
          {gallery.length > 1 ? (
            <>
              <View pointerEvents="box-none" style={{ position: "absolute", left: 12, right: 12, top: height / 2 - 22, flexDirection: "row", justifyContent: "space-between" }}>
                {([-1, 1] as const).map((direction) => {
                  const target = current + direction;
                  const disabled = target < 0 || target >= gallery.length;
                  return (
                    <NativePressable
                      key={direction}
                      accessibilityRole="button"
                      accessibilityLabel={direction < 0 ? "Previous vehicle photo" : "Next vehicle photo"}
                      disabled={disabled}
                      onPress={() => scroll.current?.scrollTo({ x: target * width, animated: true })}
                      style={({ pressed }) => ({
                        width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22,
                        backgroundColor: Market.surface, opacity: disabled ? 0.48 : pressed ? 0.72 : 1,
                      })}
                    >
                      <Ionicons aria-hidden name={direction < 0 ? "chevron-back" : "chevron-forward"} size={21} color={Market.ink} />
                    </NativePressable>
                  );
                })}
              </View>
              <View pointerEvents="none" style={{ position: "absolute", top: height - 34, alignSelf: "center", backgroundColor: "#112B21DB", paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12 }}>
                <Text accessibilityLiveRegion="polite" style={{ fontSize: 12, color: Market.surface, fontWeight: "700" }}>
                  Photo {current + 1} of {gallery.length}
                </Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ padding: 8, gap: 8 }}>
                {gallery.map((uri, index) => (
                  <NativePressable key={`${uri}-${index}`} accessibilityRole="button"
                    accessibilityLabel={`Show vehicle photo ${index + 1}`}
                    accessibilityState={{ selected: current === index }}
                    onPress={() => scroll.current?.scrollTo({ x: index * width, animated: true })}
                    style={{ borderWidth: 2, borderColor: current === index ? Market.green : "transparent", borderRadius: 10 }}>
                    <ListingPhoto uri={uri.trim()} contentFit="contain" style={{ width: 66, height: 48, borderRadius: 8 }} />
                  </NativePressable>
                ))}
              </ScrollView>
            </>
          ) : null}
        </>
      ) : <ListingPhoto style={{ width, height }} />}
      {children}
    </View>
  );
}
