import {SafeAreaView} from "react-native-safe-area-context";
import {Ionicons} from "@expo/vector-icons";
import {Hand2MartWordmark} from "@/components/ui/Hand2MartWordmark";
import {Market} from "@/constants/marketplace";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { randomUUID } from "expo-crypto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AssistantScreen } from "./(drawer)/(tabs)/Assistant";
import { MessagesScreen } from "./(drawer)/(tabs)/Messages";
import { ProtectedWorkflow } from "@/components/seller/ProtectedWorkflow";
import { ChatKeyboardView } from "@/components/chat/ChatKeyboardView";
import { ChatWaitlist } from "@/components/chat/ChatQuickStart";
import { Button } from "@/components/ui/Button";
import { NativePressable } from "@/components/ui/NativePressable";
import { useAuth } from "@/contexts/AuthContext";
import { assistantService, type AssistantAction } from "@/services/assistant.service";
import { chatService } from "@/services/chat.service";
import type { ChatThread } from "@/types";
import { useChatRealtime } from "@/contexts/ChatRealtimeContext";
import { formatRelativeTime } from "@/utils/formatters";

type Tab = "chat" | "history" | "inbox";
const filters = [
  { id: "all", label: "All" }, { id: "buy", label: "Buy" }, { id: "sell", label: "Sell" },
  { id: "deal", label: "Deals" }, { id: "other", label: "Other" },
];

export default function ChatWorkspace() {
  const { user } = useAuth();
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  const query = new URLSearchParams();
  for (const key of ["thread", "text", "prefill", "listing", "mode", "inbox", "waitlist", "history", "entry", "class"]) {
    const value = params[key];
    if (typeof value === "string") query.set(key, value);
  }
  return <SafeAreaView style={{flex:1,backgroundColor:Market.surface}}><ProtectedWorkflow next={query.size ? `/chat?${query}` : "/chat"}>
    {user ? <SignedInChat key={user.id} userId={user.id} /> : null}
  </ProtectedWorkflow></SafeAreaView>;
}

function SignedInChat({ userId }: { userId: string }) {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const focused = useIsFocused();
  const { connectionEpoch, forgetUnread } = useChatRealtime();
  const params = useLocalSearchParams<{ thread?: string; text?: string; prefill?: string; listing?: string; mode?: string; inbox?: string; waitlist?: string; history?: string; entry?: string; class?: string }>();
  const opener = (params.text || params.prefill || "").trim().slice(0, 12000);
  const validEntry = params.entry && /^[0-9a-f-]{36}$/i.test(params.entry) ? params.entry : undefined;
  const historyLink = params.mode === "history" || params.history === "1";
  const assistantLink = params.mode === "assistant";
  const inboxLink = params.mode === "inbox" || params.inbox === "1";
  const [tab, setTab] = useState<Tab>(inboxLink ? "inbox" : historyLink ? "history" : "chat");
  const [thread, setThread] = useState<string | undefined>(params.thread);
  const lastRemembered = useRef<string | undefined>(undefined);
  const latestAssistant = useRef<string | undefined>(inboxLink ? undefined : params.thread);
  const [inboxThread, setInboxThread] = useState<string | undefined>(inboxLink ? params.thread : undefined);
  const [history, setHistory] = useState<ChatThread[]>([]);
  const [filter, setFilter] = useState(() => filters.find(({ id }) => id === params.class)?.id || "all");
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [creationError, setCreationError] = useState("");
  const [hydrating, setHydrating] = useState(!(params.thread || params.text || params.prefill || params.listing || inboxLink || historyLink || assistantLink));
  const [refresh, setRefresh] = useState(0);
  const [initialActions, setInitialActions] = useState<{ threadId: string; actions: AssistantAction[] }>();
  const creation = useRef(0);
  const entryId = useRef<string | undefined>(undefined);
  const wide = width >= 900;
  const needsHistory = tab === "history" || (wide && tab === "chat");
  const storageKey = `chat:active:${userId}`;

  const remember = useCallback((id: string, mode: "chat" | "inbox") => {
    lastRemembered.current = id;
    void AsyncStorage.setItem(storageKey, JSON.stringify({ id, mode })).catch(() => {});
  }, [storageKey]);
  const rememberAssistant = useCallback((id: string) => {
    latestAssistant.current = id;
    remember(id, "chat");
  }, [remember]);
  const rememberInbox = useCallback((id: string) => remember(id, "inbox"), [remember]);

  useEffect(() => {
    if (!params.thread && opener && !validEntry && focused) {
      entryId.current ??= randomUUID();
      router.setParams({ entry: entryId.current });
    }
  }, [focused, opener, params.thread, router, validEntry]);

  useEffect(() => {
    if (params.thread || params.text || params.prefill || params.listing || inboxLink || historyLink || assistantLink) {
      setHydrating(false);
      setTab(inboxLink ? "inbox" : historyLink ? "history" : "chat");
      if (inboxLink) setInboxThread(params.thread);
      else if (!historyLink) {
        latestAssistant.current = params.thread;
        setThread(params.thread);
      }
      if (params.thread) remember(params.thread, inboxLink ? "inbox" : "chat");
      return;
    }
    let active = true;
    void AsyncStorage.getItem(storageKey).then((raw) => {
      if (!raw || !active) return;
      const saved = JSON.parse(raw);
      if (typeof saved.id !== "string" || !saved.id) return;
      lastRemembered.current = saved.id;
      if (saved.mode === "inbox") {
        setInboxThread(saved.id);
        setTab("inbox");
      } else {
        latestAssistant.current = saved.id;
        setThread(saved.id);
      }
    }).catch(() => {}).finally(() => { if (active) setHydrating(false); });
    return () => { active = false; };
  }, [params.thread, params.text, params.prefill, params.listing, inboxLink, historyLink, assistantLink, remember, storageKey]);

  useEffect(() => {
    if (!needsHistory || !focused) return;
    let active = true;
    setLoading(true);
    setError("");
    void chatService.getSessions(filter).then((result) => {
      if (!active) return;
      if (result.success && Array.isArray(result.data)) setHistory(result.data);
      else setError(result.error || "Could not load chat history.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [needsHistory, filter, refresh, connectionEpoch, focused]);

  const onHistoryChanged = useCallback(() => setRefresh((value) => value + 1), []);

  const openAssistant = (id: string, actions?: AssistantAction[]) => {
    creation.current += 1;
    setCreating(false);
    setCreationError("");
    setInitialActions(actions?.length ? { threadId: id, actions } : undefined);
    setThread(id);
    setTab("chat");
    rememberAssistant(id);
    router.setParams({ thread: id, mode: undefined, inbox: undefined, text: undefined, prefill: undefined, listing: undefined, waitlist: undefined, entry: undefined, history: undefined });
  };

  const unavailable = (id: string) => {
    if (latestAssistant.current === id) latestAssistant.current = undefined;
    forgetUnread(id);
    if (lastRemembered.current === id) {
      lastRemembered.current = undefined;
      void AsyncStorage.removeItem(storageKey).catch(() => {});
    }
    setThread((current) => current === id ? undefined : current);
    setInboxThread((current) => current === id ? undefined : current);
    setCreationError("This conversation is unavailable.");
    if (params.thread === id) router.setParams({ thread: undefined, entry: undefined,
      mode: inboxLink ? "inbox" : undefined });
  };

  const newChat = useCallback(async (explicit: boolean) => {
    const generation = ++creation.current;
    setCreating(true);
    if (explicit) setCreationError("");
    const result = await assistantService.createSession(undefined, explicit ? randomUUID() : undefined);
    if (generation !== creation.current) return;
    if (result.success && result.data?.id) {
      const id = result.data.id;
      setThread(id);
      rememberAssistant(id);
      setTab("chat");
      setInitialActions(undefined);
      router.setParams({ thread: id, mode: undefined, inbox: undefined, text: undefined, prefill: undefined,
        listing: undefined, waitlist: undefined, entry: undefined, history: undefined });
      setRefresh((value) => value + 1);
    } else setCreationError(result.error || "Could not start a new chat.");
    setCreating(false);
  }, [rememberAssistant, router]);

  useEffect(() => {
    if (!focused || hydrating || thread || opener || params.thread || params.waitlist || tab !== "chat") return;
    void newChat(false);
    return () => { creation.current += 1; };
  }, [focused, hydrating, thread, opener, params.thread, params.waitlist, tab, newChat]);

  function selectTab(next: Tab) {
    if (next === "chat" && latestAssistant.current) setThread(latestAssistant.current);
    if (next === "inbox") {
      setInboxThread(undefined);
      router.setParams({
        mode: "inbox",
        inbox: undefined,
        thread: undefined,
        text: undefined,
        prefill: undefined,
        entry: undefined,
        history: undefined,
      });
    } else if (next === "history") {
      router.setParams({
        mode: "history",
        inbox: undefined,
        history: undefined,
        thread: undefined,
        text: undefined,
        prefill: undefined,
        entry: undefined,
      });
    } else if (latestAssistant.current) openAssistant(latestAssistant.current);
    else router.setParams({ mode: undefined, inbox: undefined, history: undefined, thread: undefined });
    setTab(next);
  }

  const historyView = (
    <ScrollView style={{ flex: 1 }} className="bg-white" contentContainerStyle={{ padding: 14, gap: 10 }}>
      <Text accessibilityRole="header" className="text-lg font-bold text-market-ink">Chat history</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
        {filters.map(({ id, label }) => (
          <Button key={id} title={label} size="sm" variant={filter === id ? "primary" : "secondary"}
            accessibilityState={{ selected: filter === id }} onPress={() => setFilter(id)} />
        ))}
      </View>
      {loading ? <Text className="text-market-muted">Loading conversations…</Text> : null}
      {error ? <><Text accessibilityRole="alert" className="text-red-800">{error}</Text><Button title="Retry history" size="sm" variant="secondary" onPress={() => setRefresh((value) => value + 1)} /></> : null}
      {!history.length && !loading && !error ? <Text className="text-market-muted">No conversations in this filter.</Text> : null}
      {history.map((item) => (
        <NativePressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: item.id === thread }}
          onPress={() => openAssistant(item.id)}
          style={({ pressed }) => ({ padding: 12, borderRadius: 10, backgroundColor: pressed || item.id === thread ? "#ECF2FD" : "#F7F7F2" })}>
          <Text numberOfLines={1} className="font-bold text-market-ink">{item.title || item.listingTitle || "Conversation"}</Text>
          {item.lastMessage?.text ? <Text numberOfLines={1} className="text-sm text-market-muted">{item.lastMessage.text.replace(/\*{1,2}([^*\n]+)\*{1,2}/g, "$1")}</Text> : null}
          {item.lastActivityAt ? <Text className="text-xs text-market-muted">{formatRelativeTime(item.lastActivityAt)}</Text> : null}
        </NativePressable>
      ))}
    </ScrollView>
  );

  return (
    <ChatKeyboardView style={{ backgroundColor: "#F7F7F2" }}>
      <View className="border-b border-market-line bg-white px-2 py-1">
        <View className="flex-row items-center">
          <NativePressable
            accessibilityRole="button"
            accessibilityLabel="Home"
            onPress={() => router.navigate("/")}
            style={{ padding: 12 }}
          >
            <Ionicons name="home-outline" size={20} color={Market.ink} />
          </NativePressable>
          <NativePressable
            accessibilityRole="button"
            accessibilityLabel="Chat"
            onPress={() => selectTab("chat")}
            style={{ flex: 1, minHeight: 48, justifyContent: "center" }}
          >
            <Hand2MartWordmark size={17} />
            <Text className="text-market-muted text-xs">
              {tab === "chat" ? "Assistant" : tab === "inbox" ? "Direct chat" : "History"}
            </Text>
          </NativePressable>
          {(["history", "inbox"] as const).map((item) => (
            <NativePressable
              key={item}
              accessibilityRole="button"
              accessibilityLabel={item === "history" ? "History" : "Inbox"}
              accessibilityState={{ selected: item === tab }}
              onPress={() => selectTab(item)}
              style={{ padding: 12 }}
            >
              <Ionicons
                name={item === "history" ? "time-outline" : "file-tray-outline"}
                color={item === tab ? Market.primary : Market.ink}
                size={21}
              />
            </NativePressable>
          ))}
          <NativePressable
            accessibilityRole="button"
            accessibilityLabel="New chat"
            disabled={creating}
            onPress={() => void newChat(true)}
            style={{ padding: 11, borderRadius: 24, backgroundColor: Market.ink }}
          >
            <Ionicons name="add" color="white" size={22} />
          </NativePressable>
        </View>
        {creationError ? (
          <Text accessibilityRole="alert" className="text-red-800">
            {creationError}
          </Text>
        ) : null}
      </View>

      {params.waitlist === "1" ? (
        <View className="bg-white p-4 gap-2">
          <Text accessibilityRole="header" className="font-bold text-market-ink">Selling waitlist</Text>
          <ChatWaitlist />
          <Button title="Back to chat" size="sm" variant="ghost" onPress={() => router.setParams({ waitlist: undefined })} />
        </View>
      ) : null}
      {hydrating ? <Text className="p-4 text-market-muted">Opening chat…</Text> : tab === "inbox" ? (
        <MessagesScreen embedded workspaceThread={inboxThread} onThread={rememberInbox} onMissingThread={unavailable} onBack={() => {
          setInboxThread(undefined);
          if (latestAssistant.current) rememberAssistant(latestAssistant.current);
          else {
            lastRemembered.current = undefined;
            void AsyncStorage.removeItem(storageKey).catch(() => {});
          }
          if (inboxLink && params.thread) router.setParams({ thread: undefined, mode: "inbox" });
        }} />
      ) : (
        <View style={{ flex: 1, flexDirection: wide ? "row" : "column" }}>
          {wide || tab === "history" ? <View style={wide ? { width: 300 } : { flex: 1 }} className="border-r border-slate-200">{historyView}</View> : null}
          {tab === "chat" && (!creating || thread || opener) && (!opener || validEntry || thread) ? <View style={{ flex: 1, minWidth: 0 }}>
            <AssistantScreen key={thread || validEntry || params.listing || "new"} onThread={rememberAssistant} onOpenMessages={openAssistant} onMissingThread={unavailable} initialActions={initialActions?.threadId === thread ? initialActions?.actions : undefined}
              onHistoryChanged={onHistoryChanged} onPrefillSent={openAssistant}
              workspace={{ threadId: thread, listingId: thread ? undefined : params.listing, prefill: thread ? undefined : opener, entryId: validEntry }} />
          </View> : null}
        </View>
      )}
    </ChatKeyboardView>
  );
}
