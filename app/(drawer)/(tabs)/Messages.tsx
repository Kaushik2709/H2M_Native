import { useCallback, useEffect, useRef, useState } from "react";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { randomUUID } from "expo-crypto";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { API_WS_BASE } from "@/config/api";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { ChatAttachmentPicker } from "@/components/chat/ChatAttachmentPicker";
import { ChatDocument } from "@/components/chat/ChatDocument";
import { NewMessagePicker } from "@/components/chat/NewMessagePicker";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useChatScroll } from "@/hooks/useChatScroll";
import { useChatAttachmentDraft } from "@/hooks/useChatAttachmentDraft";
import { useAuth } from "@/contexts/AuthContext";
import { authService } from "@/services/auth.service";
import { chatService } from "@/services/chat.service";
import type { ChatThread } from "@/types";
import { formatRelativeTime } from "@/utils/formatters";

export default function MessagesScreen() {
  const { user, isAuthenticated } = useAuth();
  const focused = useIsFocused();
  const router = useRouter();
  const { threadId } = useLocalSearchParams<{ threadId?: string }>();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const selectedRef = useRef<string | null>(null);
  const readMarker = useRef("");
  const pendingMessage = useRef<{ threadId: string; text: string; id: string; mediaUrl?: string } | null>(null);
  const attachment = useChatAttachmentDraft(JSON.stringify([user?.id, selectedId]));
  const chatScroll = useChatScroll(selectedId);

  const loadInbox = useCallback(async () => {
    const [result, unread] = await Promise.all([
      user?.userType === "dealer" ? chatService.getDealerInbox() : chatService.getSessions(),
      chatService.getUnread(),
    ]);
    if (result.success && Array.isArray(result.data)) {
      const counts = new Map((Array.isArray(unread.data) ? unread.data : []).map((entry) => [entry.threadId, entry.unreadCount]));
      setThreads(result.data.filter((entry) => !!entry.counterpartyRole || !!entry.handoffKey).map((entry) => ({
        ...entry, unreadCount: counts.get(entry.id) ?? entry.unreadCount,
      })));
      setError("");
    } else {
      setError(result.error || "Your inbox could not be loaded.");
    }
    setLoading(false);
  }, [user?.userType]);

  const loadThread = useCallback(async (id: string, markRead: boolean) => {
    const response = await chatService.getSession(id);
    if (selectedRef.current !== id) return;
    if (response.success && response.data) {
      setThread(response.data);
      setError("");
      const last = response.data.messages?.at(-1);
      const marker = `${id}:${last?.id ?? ""}`;
      if (markRead && readMarker.current !== marker) {
        readMarker.current = marker;
        const result = await chatService.markRead(id, last?.timestamp);
        if (!result.success && readMarker.current === marker) readMarker.current = "";
        if (result.success) {
          setThreads((items) => items.map((entry) => entry.id === id ? { ...entry, unreadCount: 0 } : entry));
        }
      }
    } else {
      setError(response.error || "This conversation could not be loaded.");
    }
    setLoading(false);
  }, []);

  const selectThread = useCallback((id: string | null) => {
    readMarker.current = "";
    selectedRef.current = id;
    setSelectedId(id);
    setThread(null);
    setDraft("");
    setError("");
    if (id) {
      setLoading(true);
      void loadThread(id, true);
    }
  }, [loadThread]);

  useEffect(() => {
    if (!isAuthenticated) {
      setPickerOpen(false);
      selectedRef.current = null;
      setSelectedId(null);
      setThread(null);
      setThreads([]);
      setDraft("");
      return;
    }
    if (!focused) return;

    const refresh = () => {
      const id = selectedRef.current;
      if (id) void loadThread(id, true);
      else void loadInbox();
    };

    if (threadId && selectedRef.current !== threadId) selectThread(threadId);
    else refresh();
    const interval = setInterval(refresh, 15_000);
    const token = authService.getToken();
    const socket = token ? new WebSocket(`${API_WS_BASE}/ws/chat`, ["h2m-chat-v1", `h2m-auth.${token}`]) : null;
    if (socket) {
      socket.onmessage = ({ data }) => {
        try {
          const event = JSON.parse(String(data));
          if (["direct_message", "dealer_handoff", "thread_read"].includes(event.type)) refresh();
        } catch {
          // The REST refresh covers malformed or unavailable socket frames.
        }
      };
    }
    return () => { clearInterval(interval); socket?.close(); };
  }, [focused, isAuthenticated, loadInbox, loadThread, selectThread, threadId]);

  const send = async () => {
    const text = draft.trim();
    if (!selectedId || (!text && !attachment.file) || sending || attachment.picking) return;

    setSending(true);
    setError("");
    try {
      const uploaded = await attachment.upload();
      if (selectedRef.current !== selectedId) return;
      const mediaUrl = uploaded?.media_url;
      if (pendingMessage.current?.threadId !== selectedId || pendingMessage.current.text !== text || pendingMessage.current.mediaUrl !== mediaUrl) {
        pendingMessage.current = { threadId: selectedId, text, mediaUrl, id: randomUUID() };
      }
      const result = await chatService.sendDirectMessage(selectedId, text, pendingMessage.current.id, uploaded);
      if (selectedRef.current !== selectedId) return;
      if (result.success) {
        chatScroll.follow();
        pendingMessage.current = null;
        setDraft("");
        attachment.clear();
        await loadThread(selectedId, true);
      } else {
        setError(result.error || "Message could not be sent. Your draft is still here.");
      }
    } catch (failure) {
      if (selectedRef.current === selectedId) setError(failure instanceof Error ? failure.message : "Could not send the attachment.");
    } finally {
      setSending(false);
    }
  };

  if (!isAuthenticated) {
    return <AuthPromptCard title="Your conversations" subtitle="Sign in to reply to buyers or pick up your conversation with a dealer." />;
  }

  return (
    <View className="flex-1 bg-[#F6F7F3]">
      {selectedId ? (
        <View className="w-full max-w-[760px] self-center px-4 pb-2 bg-white border-b border-slate-200">
          <View className="self-start">
            <Button title="Back to messages" variant="ghost" leftIcon="arrow-back" onPress={() => { router.setParams({ threadId: undefined }); selectThread(null); void loadInbox(); }} />
          </View>
          <Text accessibilityRole="header" className="text-slate-950 text-lg font-extrabold">{thread?.counterpartyName || "Conversation"}</Text>
        </View>
      ) : null}
      <ScrollView ref={chatScroll.ref} onContentSizeChange={chatScroll.onContentSizeChange} onScroll={chatScroll.onScroll} scrollEventThrottle={16}
        contentContainerStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", padding: 18 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => {
          setLoading(true);
          if (selectedId) void loadThread(selectedId, true);
          else void loadInbox();
        }} />}
      >
        {!selectedId ? <Text accessibilityRole="header" className="text-slate-950 text-3xl font-black mt-2 mb-4">Messages</Text> : null}
        {!selectedId ? (
          <View className="self-start flex-row gap-2 mb-4">
            <Button title="New message" variant="secondary" leftIcon="add" onPress={() => setPickerOpen(true)} />
            <Button title="Assistant" variant="ghost" onPress={() => router.navigate("/(drawer)/(tabs)/Assistant")} />
          </View>
        ) : null}
        {thread?.counterpartyRole === "dealer" ? (
          <View className="self-start mb-3">
            <Button title="Open in assistant" variant="ghost" size="sm" onPress={() => router.push({ pathname: "/(drawer)/(tabs)/Assistant", params: { threadId: thread.id } })} />
          </View>
        ) : null}
        {loading && !thread ? <Text accessibilityLiveRegion="polite" className="text-sm text-slate-600 mb-3">Loading messages…</Text> : null}
        {error ? (
          <View className="mb-3">
            <Text accessibilityRole="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</Text>
            {!thread ? <Button title="Retry messages" variant="ghost" onPress={() => selectedId ? void loadThread(selectedId, true) : void loadInbox()} /> : null}
          </View>
        ) : null}
        {thread && !thread.messages?.length ? (
          <Text className="text-sm text-slate-600">Write the first message below.</Text>
        ) : null}

        {selectedId ? thread?.messages?.map((message) => (
          <View key={message.id} className={`max-w-[85%] rounded-2xl px-4 py-3 mb-2 ${message.sender === "self" ? "self-end bg-blue-700" : "self-start bg-white border border-slate-200"}`}>
            {message.text ? <Text className={message.sender === "self" ? "text-white" : "text-slate-800"}>{message.text}</Text> : null}
            {message.media_url ? <ChatDocument url={message.media_url} type={message.type} /> : null}
          </View>
        )) : threads.map((entry) => (
          <Pressable key={entry.id} accessibilityRole="button" onPress={() => selectThread(entry.id)} className="flex-row items-center gap-3 bg-white border border-slate-200 p-4 rounded-2xl mb-2">
            <Ionicons name="chatbubble-ellipses-outline" size={23} color="#1D4ED8" />
            <View className="flex-1">
              <Text className="font-extrabold text-slate-900">{entry.counterpartyName || entry.title || "Conversation"}</Text>
              <Text numberOfLines={1} className="text-slate-600 mt-1">{entry.lastMessage?.text || entry.title || "Open conversation"}</Text>
            </View>
            {entry.lastActivityAt ? <Text className="text-xs text-slate-500">{formatRelativeTime(entry.lastActivityAt)}</Text> : null}
            {entry.unreadCount ? <Badge label={String(entry.unreadCount)} tone="info" /> : null}
          </Pressable>
        ))}

        {!selectedId && !loading && !error && !threads.length ? (
          <EmptyState icon="chatbubbles-outline" title="No conversations yet" description="Messages about vehicle listings appear here." />
        ) : null}
      </ScrollView>
      {thread ? (
        <View className="w-full max-w-[760px] self-center gap-2 p-4 border-t border-slate-200 bg-white">
          <ChatAttachmentPicker fileName={attachment.file?.name} error={attachment.error} disabled={sending} picking={attachment.picking}
            onPick={() => void attachment.pick()} onRemove={attachment.clear} />
          <View className="flex-row gap-2">
            <TextInput editable={!sending} accessibilityLabel="Message" value={draft} onChangeText={setDraft} maxLength={4000} placeholder="Write a message" className="flex-1 min-w-0 bg-slate-50 rounded-xl border border-slate-200 px-4 text-slate-900" />
            <Button title="Send" loading={sending} disabled={attachment.picking || (!draft.trim() && !attachment.file)} onPress={() => void send()} />
          </View>
        </View>
      ) : null}
      {pickerOpen ? (
        <NewMessagePicker userId={user?.id} onClose={() => setPickerOpen(false)} onSelect={(id) => {
          setPickerOpen(false);
          selectThread(id);
        }} />
      ) : null}
    </View>
  );
}
