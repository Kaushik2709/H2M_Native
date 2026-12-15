import Svg, { Path, Circle } from "react-native-svg";
import { StyleSheet, Text, View } from "react-native";

const ROAD = "M26 34 C26 16 74 14 74 36 C74 54 40 62 28 82 L76 82";
const VIEWBOX = "14 8 76 86";
/** Width / height of the symbol's viewBox. */
export const SYMBOL_RATIO = 76 / 86;

export type SymbolTone = "light" | "dark" | "blue" | "mono";

const TONES: Record<SymbolTone, { edge: string; road: string; line: string; pin: string; dot: string }> = {
  // On white or cream.
  light: { edge: "#2463EB", road: "#0F1729", line: "#FFFFFF", pin: "#2463EB", dot: "#FFFFFF" },
  // On navy.
  dark: { edge: "#4C8DF6", road: "#16213A", line: "#F1F4F9", pin: "#4C8DF6", dot: "#F1F4F9" },
  // On brand blue.
  blue: { edge: "#FFFFFF", road: "#0F1729", line: "#FFFFFF", pin: "#FFFFFF", dot: "#FFFFFF" },
  // One colour, for print and stamps.
  mono: { edge: "#0F1729", road: "#0F1729", line: "#FFFFFF", pin: "#0F1729", dot: "#FFFFFF" },
};

type SymbolProps = {
  /** Rendered height in px. Width follows the symbol's ratio. */
  size?: number;
  tone?: SymbolTone;
  /** Force the small-size cut (no dashes). Defaults to on below 32 px. */
  small?: boolean;
};

export function BrandSymbol({ size = 32, tone = "light", small }: SymbolProps) {
  const c = TONES[tone];
  const cut = small ?? size < 32;
  return (
    <Svg viewBox={VIEWBOX} width={size * SYMBOL_RATIO} height={size}>
      {cut ? (
        <>
          <Path
            d={ROAD}
            fill="none"
            stroke={c.edge}
            strokeWidth={24}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d={ROAD}
            fill="none"
            stroke={c.road}
            strokeWidth={12}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx={80} cy={82} r={9} fill={c.pin} />
        </>
      ) : (
        <>
          <Path
            d={ROAD}
            fill="none"
            stroke={c.edge}
            strokeWidth={22}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d={ROAD}
            fill="none"
            stroke={c.road}
            strokeWidth={15}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d={ROAD}
            fill="none"
            stroke={c.line}
            strokeWidth={2.2}
            strokeDasharray="5 5"
            strokeLinecap="round"
          />
          <Circle cx={26} cy={34} r={4.2} fill="none" stroke={c.line} strokeWidth={2.2} />
          <Circle cx={80} cy={82} r={8} fill={c.pin} />
          <Circle cx={80} cy={82} r={3} fill={c.dot} />
        </>
      )}
    </Svg>
  );
}

export function Hand2MartWordmark({ size = 18, heading = false }: { size?: number; heading?: boolean }) {
  return (
    <View
      accessible={heading}
      accessibilityRole={heading ? "header" : undefined}
      accessibilityLabel={heading ? "Hand2Mart" : undefined}
      aria-hidden={!heading}
      style={styles.wordmark}
    >
      <Text
        maxFontSizeMultiplier={1.3}
        style={[styles.letters, { fontSize: size, letterSpacing: -size * 0.048 }]}
      >
        Hand
      </Text>
      <View style={{ marginHorizontal: 1, transform: [{ translateY: 1 }] }}>
        <BrandSymbol size={size * 0.8} small={false} />
      </View>
      <Text
        maxFontSizeMultiplier={1.3}
        style={[styles.letters, { fontSize: size, letterSpacing: -size * 0.048 }]}
      >
        Mart
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wordmark: { flexDirection: "row", alignItems: "center", paddingBottom: 4 },
  letters: { color: "#0F1729", fontFamily: "InterTight_600SemiBold" },
});
