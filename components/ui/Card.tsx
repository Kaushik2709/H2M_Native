import React from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Shadows } from "@/constants/theme";
import { ScalePressable } from "@/components/motion/MotionPrimitives";
import { Market } from "@/constants/marketplace";
import { ListingPhoto } from "./ListingPhoto";
import { NativePressable } from "@/components/ui/NativePressable";
import { formatCompactINR, formatKilometers } from "@/utils/formatters";

export interface CardProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  className?: string;
  variant?: "default" | "outlined" | "ghost";
  padding?: number;
  shadow?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  style,
  onPress,
  className = "",
  variant = "default",
  padding,
  shadow,
}) => {
  const baseClasses = "bg-white rounded-2xl overflow-hidden p-4";
  const variantClasses = {
    default: "border border-slate-200",
    outlined: "border border-slate-200 bg-transparent",
    ghost: "bg-transparent border-0",
  };

  const containerClasses = `${baseClasses} ${variantClasses[variant]} ${className}`;
  const dynamicStyle = [padding !== undefined ? { padding } : undefined, style];

  const variantShadowStyle =
    shadow === false
      ? undefined
      : shadow === true
        ? Shadows.lg
        : variant === "default"
          ? Shadows.md
          : undefined;

  if (onPress) {
    return (
      <ScalePressable onPress={onPress} scaleTo={0.982} style={[variantShadowStyle, ...dynamicStyle]}>
        <View className={containerClasses}>{children}</View>
      </ScalePressable>
    );
  }

  return (
    <View className={containerClasses} style={[variantShadowStyle, ...dynamicStyle]}>
      {children}
    </View>
  );
};

export interface VehicleCardProps {
  id: string;
  title: string;
  price: number;
  year: number;
  fuelType: string;
  transmission: string;
  kilometers?: number | null;
  location: string;
  images: string[];
  isAuction?: boolean;
  auctionStatus?: string;
  saleStatus?: string;
  onPress: () => void;
  onWishlistPress?: () => void;
  isWishlisted?: boolean;
  matchNotes?: string[];
  compact?: boolean;
  featured?: boolean;
}

export const VehicleCard: React.FC<VehicleCardProps> = ({
  title, price, year, fuelType, transmission, kilometers, location, images, isAuction = false,
  auctionStatus, saleStatus, onPress, onWishlistPress, isWishlisted = false, matchNotes, compact = false, featured = false,
}) => {
  const photo = images?.find((uri) => typeof uri === "string" && uri.trim());
  const status = saleStatus === "reserved" || saleStatus === "sold" ? saleStatus : undefined;
  const metadata = [year ? String(year) : "", typeof kilometers === "number" ? formatKilometers(kilometers, true) : "", fuelType, transmission].filter(Boolean);

  return (
    <View style={[cardStyles.listing, compact && { width: 224, marginRight: 12 }]}>
      <NativePressable
        accessibilityRole="button"
        accessibilityLabel={`${isAuction ? "Auction, " : ""}${title}, ${formatCompactINR(price)}${location ? `, ${location}` : ""}${matchNotes?.length ? `, close match. ${matchNotes.join(". ")}` : ""}`}
        onPress={onPress}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
      >
        <View style={{ position: "relative" }}>
          <ListingPhoto uri={photo} style={{ width: "100%", aspectRatio: compact ? 1.7 : 1.8 }} />
          {isAuction || featured || status ? (
            <View style={[cardStyles.tags, { right: onWishlistPress ? 64 : 12 }]}>
              {isAuction ? <Text style={[cardStyles.tag, { backgroundColor: Market.forest, color: Market.surface }]}>{auctionStatus || "Auction"}</Text> : null}
              {status ? <Text style={cardStyles.tag}>{status}</Text> : null}
              {featured ? <Text style={cardStyles.tag}>Featured</Text> : null}
            </View>
          ) : null}
        </View>
        <View style={{ padding: compact ? 12 : 15 }}>
          <Text numberOfLines={2} style={[cardStyles.title, compact && { fontSize: 15 }]}>{title}</Text>
          {location ? (
            <View style={{ flexDirection: "row", gap: 4, alignItems: "center", marginTop: 4 }}>
              <Ionicons name="location-outline" size={14} color={Market.muted} />
              <Text numberOfLines={1} style={{ flex: 1, color: Market.muted, fontSize: 13 }}>{location}</Text>
            </View>
          ) : null}
          {!compact && metadata.length > 0 ? <Text numberOfLines={2} style={cardStyles.metadata}>{metadata.join("  ·  ")}</Text> : null}
          {matchNotes?.length ? (
            <Text style={cardStyles.matchNotes}>{`Close match · ${matchNotes.join(" · ")}`}</Text>
          ) : null}
          <View style={[cardStyles.priceRow, !compact && { borderTopWidth: 1, borderTopColor: Market.line, paddingTop: 12 }]}>
            <Text style={[cardStyles.price, compact && { fontSize: 17 }]}>{formatCompactINR(price)}</Text>
            <Ionicons name="arrow-forward" size={18} color={Market.green} />
          </View>
        </View>
      </NativePressable>
      {onWishlistPress ? (
        <NativePressable
          accessibilityRole="button"
          accessibilityLabel={isWishlisted ? `Remove ${title} from saved vehicles` : `Save ${title}`}
          accessibilityState={{ selected: isWishlisted }}
          onPress={onWishlistPress}
          style={({ pressed }) => [cardStyles.save, { backgroundColor: pressed || isWishlisted ? Market.light : Market.surface }]}
        >
          <Ionicons name={isWishlisted ? "heart" : "heart-outline"} size={22} color={isWishlisted ? "#B32A40" : Market.ink} />
        </NativePressable>
      ) : null}
    </View>
  );
};

const cardStyles = StyleSheet.create({
  listing: { borderRadius: 15, borderWidth: 1, borderColor: Market.line, backgroundColor: Market.surface, overflow: "hidden" },
  tags: { position: "absolute", top: 12, left: 12, flexDirection: "row", flexWrap: "wrap", gap: 5 },
  tag: { alignSelf: "flex-start", borderRadius: 7, paddingHorizontal: 8, paddingVertical: 5, color: Market.ink, backgroundColor: Market.light, fontSize: 11, lineHeight: 14, fontWeight: "700", textTransform: "capitalize" },
  save: { position: "absolute", top: 10, right: 10, borderRadius: 24, width: 44, height: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: Market.line },
  title: { color: Market.ink, fontSize: 18, fontWeight: "800", letterSpacing: -0.35 },
  metadata: { color: Market.muted, fontSize: 13, marginTop: 10, textTransform: "capitalize" },
  matchNotes: { fontSize: 13, color: Market.forest, backgroundColor: Market.light, borderRadius: 8, padding: 8, marginTop: 10 },
  priceRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 11, gap: 8 },
  price: { color: Market.forest, fontSize: 22, fontWeight: "800", letterSpacing: -0.45 },
});

export default Card;
