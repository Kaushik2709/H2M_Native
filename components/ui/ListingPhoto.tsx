import React, { useState } from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { Market } from "@/constants/marketplace";

export function ListingPhoto({ uri, style }: { uri?: string; style?: StyleProp<ViewStyle> }) {
  const [failedUri, setFailedUri] = useState<string>();
  return (
    <View style={[{ backgroundColor: Market.light, overflow: "hidden" }, style]}>
      {uri && uri !== failedUri ? (
        <Image
          source={{ uri }}
          recyclingKey={uri}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          accessible={false}
          onError={() => setFailedUri(uri)}
        />
      ) : (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 6 }}>
          <Ionicons name="image-outline" size={27} color={Market.muted} />
          <Text style={{ color: Market.muted, fontSize: 12, fontWeight: "600" }}>Photo unavailable</Text>
        </View>
      )}
    </View>
  );
}
