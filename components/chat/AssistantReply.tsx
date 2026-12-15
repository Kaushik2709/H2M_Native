import {useAuth} from "@/contexts/AuthContext";
import {canSell} from "@/lib/closed-launch";
import {siteLink} from "@/lib/chat-links";
import { Link } from "expo-router";
import { useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { Market } from "@/constants/marketplace";
import { Button } from "@/components/ui/Button";
import { marketplaceDestination } from "@/utils/marketplace-links";

const inlineMarkup = /(\[[^\]\n]+\]\((?:https?:\/\/|\/(?!\/))[^\s)]*\)|https?:\/\/[^\s<>*]+|\/(?:vehicles\/[a-f0-9-]{36}|(?:sell|chat)(?=[?/#\s]|$)|(?:bookings|test-drives|purchase-requests)(?=[?/#\s]|$))(?:\?[^\s<>*]+)?|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/gi;

function ReplyLink({ url, label }: { url: string; label?: string }) {
  const {user}=useAuth();
  const destination = marketplaceDestination(url, true);
  if (destination) {
    const name = typeof destination === "string" ? destination : destination.pathname;
    const fallback = name === "/Bookings" ? "View activity" : name === "/Sell" ? "Sell a vehicle" :
      name === "/vehicles/[id]" ? (typeof destination === "object" && destination.params?.inspect === "1" ? "Book an inspection" : "View vehicle") : url;
    return <Link href={destination} style={styles.link}>{label ?? siteLink(url,{canSell:canSell(user)})?.label ?? fallback}</Link>;
  }
  try {
    const address = new URL(url);
    if (["https:", "http:"].includes(address.protocol) && !address.username && !address.password) {
      return <Text accessibilityRole="link" onPress={() => { void Linking.openURL(address.href).catch(() => {}); }} style={styles.link}>{label ?? url}</Text>;
    }
  } catch {}
  return <Text>{label ?? url}</Text>;
}

function renderInline(line: string) {
  return line.split(inlineMarkup).map((part, index) => {
    if (index % 2 === 0) return part;
    const link = /^\[([^\]]+)\]\(([^\s)]+)\)$/.exec(part);
    if (link) return <ReplyLink key={index} label={link[1]} url={link[2]} />;
    if (/^(?:https?:\/\/|\/)/i.test(part)) {
      const url = part.replace(/[.,;!?]+$/, "");
      return <Text key={index}><ReplyLink url={url} />{part.slice(url.length)}</Text>;
    }
    const delimiterLength = part.startsWith("**") ? 2 : 1;
    return <Text key={index} style={styles.bold}>{part.slice(delimiterLength, -delimiterLength)}</Text>;
  });
}

const tableRow = (line: string) => line.trim().startsWith("|") && line.trim().endsWith("|");
const cells = (line: string) => line.trim().slice(1, -1).split("|").map((cell) => cell.trim());

function ReplyBody({ text }: { text: string }) {
  const lines = text.trim().split(/\r?\n/);
  const blocks: (string | string[][])[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const divider = lines[index + 1];
    if (tableRow(line) && divider && tableRow(divider) && cells(divider).every((cell) => /^:?-{2,}:?$/.test(cell))) {
      const rows = [cells(line)];
      index += 2;
      while (index < lines.length && tableRow(lines[index])) {
        rows.push(cells(lines[index]));
        index += 1;
      }
      index -= 1;
      blocks.push(rows);
    } else blocks.push(line);
  }

  return (
    <View style={styles.reply}>
      {blocks.map((rawLine, index) => {
        if (Array.isArray(rawLine)) {
          return (
            <ScrollView key={index} horizontal showsHorizontalScrollIndicator style={{ maxWidth: 560 }}>
              <View>
                {rawLine.map((row, rowIndex) => (
                  <View key={rowIndex} style={styles.tableRow}>
                    {rawLine[0].map((_, column) => (
                      <Text key={column} style={[styles.text, styles.tableCell, rowIndex === 0 && styles.bold]}>
                        {renderInline(row[column] || "—")}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          );
        }
        const line = rawLine.trim();
        if (!line) return <View key={index} style={styles.paragraphBreak} />;
        const heading = /^#{1,6}\s+(.+)$/.exec(line);
        const title = /^(\d+[.)]\s+)(\*\*[^*]+\*\*|\*[^*]+\*)$/.test(line);
        const content = heading?.[1] ?? line.replace(/^[-*]\s+/, "• ");
        return (
          <Text key={index} selectable style={[styles.text, (heading || title) && styles.title]}>
            {renderInline(content)}
          </Text>
        );
      })}
    </View>
  );
}

export function AssistantReply({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const [openSection, setOpenSection] = useState<number>();
  const lines = text.trim().split(/\r?\n/);
  const starts = lines.flatMap((line, index) => (
    /^\s*(?:[1-9][.)]\s+|#{2,4}\s+)(?:\*{1,2})?\S/.test(line) ? [index] : []
  ));
  const sections = starts.length > 1 ? starts.map((start, index) => ({
    title: lines[start].trim().replace(/^\s*(?:[1-9][.)]\s+|#{2,4}\s+)/, "").replace(/\*/g, ""),
    body: lines.slice(start + 1, starts[index + 1]).join("\n").trim(),
  })) : [];
  if (text.length > 360 && sections.length && sections.every((section) => section.body)) {
    return (
      <View style={styles.reply}>
        {starts[0] > 0 ? <ReplyBody text={lines.slice(0, starts[0]).join("\n")} /> : null}
        {sections.map((section, index) => (
          <View key={index} style={styles.reply}>
            <Button title={section.title} size="sm" variant="secondary"
              rightIcon={openSection === index ? "chevron-up" : "chevron-down"}
              accessibilityState={{ expanded: openSection === index }}
              onPress={() => setOpenSection(openSection === index ? undefined : index)} />
            {openSection === index ? <ReplyBody text={section.body} /> : null}
          </View>
        ))}
      </View>
    );
  }
  const long = text.length > 360 && !lines.some(tableRow);
  return (
    <View style={styles.reply}>
      <ReplyBody text={long && !expanded ? text.slice(0, 340).replace(/\s+\S*$/, "") + "…" : text} />
      {long ? <Button title={expanded ? "Show less" : "Read the full reply"} size="sm" variant="ghost"
        accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  reply: { gap: 3 },
  text: { fontFamily:"Inter_400Regular", color: Market.ink, fontSize: 15, lineHeight: 22 },
  title: { fontWeight: "700", fontSize: 16 },
  bold: { fontWeight: "700" },
  link: { color: Market.ink, fontWeight: "700", textDecorationLine: "underline" },
  paragraphBreak: { height: 5 },
  tableRow: { flexDirection: "row", borderBottomWidth: 1, borderColor: Market.line },
  tableCell: { width: 130, padding: 8 },
});
