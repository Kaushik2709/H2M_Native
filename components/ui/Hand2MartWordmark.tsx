import { StyleSheet, Text, View } from "react-native";

export function Hand2MartWordmark({ size = 18, heading = false }: { size?: number; heading?: boolean }) {
  return (
    <View
      accessible={heading}
      accessibilityRole={heading ? "header" : undefined}
      accessibilityLabel={heading ? "Hand2Mart" : undefined}
      aria-hidden={!heading}
      style={styles.wordmark}
    >
      <Text maxFontSizeMultiplier={1.3} style={[styles.letters, { fontSize: size }]}>Hand</Text>
      <Text maxFontSizeMultiplier={1.3} style={[styles.letters, styles.numeral, { fontSize: size + 2 }]}>2</Text>
      <Text maxFontSizeMultiplier={1.3} style={[styles.letters, { fontSize: size }]}>Mart</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wordmark: { flexDirection: "row", alignItems: "baseline", paddingBottom: 4 },
  letters: { color: "#152033", fontWeight: "800", letterSpacing: -0.65 },
  numeral: { color: "#2456CF", marginHorizontal: 1, transform: [{ translateY: 3 }] },
});
