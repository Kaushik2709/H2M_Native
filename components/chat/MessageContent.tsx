import { useState, useEffect, type PropsWithChildren } from "react";
import { Text, View, Pressable, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Market } from "@/constants/marketplace";
import { motion } from "@/constants/motion";
import { chatService } from "@/services/chat.service";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { CarHistory } from "@/components/vehicle/CarHistory";
import { carHistoryOfferOf, historyCtaFor } from "@/lib/car-history";
import {
  documentRequestOf,
  askedDocumentsText,
  askDocumentsLabel,
  requestDocumentsError,
} from "@/lib/agent-documents";
import type { ChatFeedback, ChatMessage, Comparison } from "@/types";

export function AgentLabel({ assistant = false }) {
  return (
    <View className="flex-row items-center gap-2">
      <LinearGradient
        colors={[Market.primary, Market.primaryStrong]}
        style={{ padding: 4, borderRadius: 12, boxShadow: "0 2px 8px #2463eb55" }}
      >
        <Ionicons name="sparkles" color="white" size={12} />
      </LinearGradient>
      <Text style={{ fontFamily: "Inter_600SemiBold", color: Market.primaryStrong, fontSize: 13 }}>
        Hand2Mart {assistant ? "assistant" : "agent"}
      </Text>
    </View>
  );
}

export function Bubble({ sender, children }: PropsWithChildren<{ sender: string }>) {
  const self = sender === "self",
    agent = sender === "agent";
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(1, {
      duration: motion.base,
      easing: motion.apple,
      reduceMotion: ReduceMotion.System,
    });
  }, [progress]);
  const entrance = useAnimatedStyle(() => ({
    opacity: 0.4 + 0.6 * progress.value,
    transform: [{ translateY: 8 * (1 - progress.value) }, { scale: 0.97 + 0.03 * progress.value }],
  }));
  return (
    <Animated.View
      style={[{ alignSelf: self ? "flex-end" : "flex-start", maxWidth: "85%", gap: 6 }, entrance]}
    >
      {agent && <AgentLabel />}
      <View
        style={{
          backgroundColor: agent ? Market.surface2 : Market.surface,
          borderRadius: 20,
          overflow: "hidden",
          padding: 14,
          gap: 6,
          borderWidth: agent || self ? 0 : 1,
          borderColor: Market.line,
        }}
      >
        {self && (
          <LinearGradient colors={[Market.primary, Market.primaryStrong]} style={StyleSheet.absoluteFill} />
        )}
        {children}
      </View>
    </Animated.View>
  );
}

function TypingDot({ index }: { index: number }) {
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withDelay(
      index * 150,
      withRepeat(withTiming(1, { duration: 550, reduceMotion: ReduceMotion.System }), -1, true),
    );
  }, [index, pulse]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.3 + 0.7 * pulse.value,
    transform: [{ translateY: -2 * pulse.value }],
  }));
  return (
    <Animated.View
      style={[{ width: 6, height: 6, borderRadius: 3, backgroundColor: Market.primary }, style]}
    />
  );
}
export function Typing() {
  return (
    <View
      accessible
      accessibilityLabel="Preparing a reply"
      accessibilityLiveRegion="polite"
      className="p-3 gap-1 flex-row"
    >
      {[0, 1, 2].map((i) => (
        <TypingDot index={i} key={i} />
      ))}
    </View>
  );
}

function ComparisonTable({ data }: { data: Comparison }) {
  const [heights, setHeights] = useState<Record<number, number>>({});
  const rows = [{ label: "", values: data.offers.map((_, i) => "Offer " + (i + 1)) }, ...data.rows];
  function column(index: number) {
    return (
      <View key={index} style={{ width: index < 0 ? 104 : 136 }}>
        {rows.map((row, i) => (
          <Text
            key={i}
            style={{
              minHeight: heights[i] || 40,
              padding: 8,
              borderBottomWidth: 1,
              borderColor: Market.line,
              fontWeight: index < 0 || !i ? "700" : "400",
            }}
            onLayout={(e) => {
              const h = e.nativeEvent.layout.height;
              if (h > (heights[i] || 40)) setHeights((old) => ({ ...old, [i]: Math.max(old[i] || 0, h) }));
            }}
          >
            {index < 0 ? row.label : String(row.values[index] ?? "—")}
          </Text>
        ))}
      </View>
    );
  }
  return (
    <View className="rounded-2xl bg-white p-3 gap-2">
      <Text className="font-bold">{data.title}</Text>
      <View className="flex-row">
        {column(-1)}
        <ScrollView horizontal>{data.offers.map((_, i) => column(i))}</ScrollView>
      </View>
      <Text className="leading-6">{data.opinion}</Text>
    </View>
  );
}

export function AgentNotes({
  message,
  threadId,
  openChat,
}: {
  message: ChatMessage;
  threadId?: string;
  openChat: (id: string) => void;
}) {
  const { user } = useAuth();
  const [feedback, setFeedback] = useState(message.feedback);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState("");
  const [error, setError] = useState("");
  const docs = documentRequestOf(message);
  const history = carHistoryOfferOf(message);
  const directId = asked || docs?.direct_thread_id;
  async function vote(value: ChatFeedback) {
    const next = value === feedback ? null : value;
    setBusy(true);
    setError("");
    const result = await chatService.feedback(message.id, next);
    if (result.success) setFeedback(next);
    else setError(result.error || "Could not send feedback.");
    setBusy(false);
  }
  async function ask() {
    if (!docs) return;
    setBusy(true);
    setError("");
    const result = await chatService.requestDocuments(docs.listing_id, docs.kinds, threadId);
    if (result.success && result.data?.threadId) setAsked(result.data.threadId);
    else setError(requestDocumentsError(result));
    setBusy(false);
  }
  return (
    <>
      {message.comparison &&
        Array.isArray(message.comparison.rows) &&
        Array.isArray(message.comparison.offers) && <ComparisonTable data={message.comparison} />}
      {docs && (
        <View className="bg-white border border-market-line rounded-2xl p-3 gap-2">
          <Text>
            {docs.state === "offered" && !asked ? askDocumentsLabel(docs) : askedDocumentsText(docs)}
          </Text>
          {directId ? (
            <Button title="Open chat" variant="outline" onPress={() => openChat(directId)} />
          ) : (
            docs.state === "offered" && <Button title="Ask" variant="outline" disabled={busy} onPress={ask} />
          )}
        </View>
      )}
      {history && historyCtaFor(user, {}) === "show" && (
        <CarHistory id={history.listing_id} name={history.listing_name} source="chat" />
      )}
      {!message.id.includes(":reply:") && (
        <View className="flex-row">
          {(["up", "down"] as const).map((value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityLabel={value === "up" ? "Helpful" : "Not helpful"}
              accessibilityState={{ selected: feedback === value }}
              disabled={busy}
              onPress={() => vote(value)}
              style={{ padding: 12 }}
            >
              <Ionicons
                name={value === "up" ? "thumbs-up-outline" : "thumbs-down-outline"}
                size={20}
                color={feedback === value ? Market.primary : Market.muted}
              />
            </Pressable>
          ))}
        </View>
      )}
      {!!error && (
        <Text accessibilityRole="alert" className="text-red-800">
          {error}
        </Text>
      )}
    </>
  );
}
