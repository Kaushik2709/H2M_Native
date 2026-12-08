import { useCallback, useEffect, useRef, useState } from "react";
import { Redirect, useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "expo-crypto";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { ChatAttachmentPicker } from "@/components/chat/ChatAttachmentPicker";
import { AssistantReply } from "@/components/chat/AssistantReply";
import { ChatKeyboardView } from "@/components/chat/ChatKeyboardView";
import { ChatDocument } from "@/components/chat/ChatDocument";
import { NewMessagePicker } from "@/components/chat/NewMessagePicker";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useChatScroll } from "@/hooks/useChatScroll";
import { useChatAttachmentDraft } from "@/hooks/useChatAttachmentDraft";
import { useAuth } from "@/contexts/AuthContext";
import { authService } from "@/services/auth.service";
import { assistantService } from "@/services/assistant.service";
import { useChatRealtime } from "@/contexts/ChatRealtimeContext";
import type { ChatAttachment } from "@/services/chat-attachments.service";
import { chatService } from "@/services/chat.service";
import type { ChatDocumentKind, ChatListingDocument, ChatMessage, ChatThread } from "@/types";
import { documentLabels, flagWarning, isDirectChat, mergeChatMessages, pendingDocuments, senderOf } from "@/utils/chat";
import { formatRelativeTime } from "@/utils/formatters";

type DirectTurn = { id: string; text: string; attachment?: ChatAttachment };

export default function MessagesEntry() {
  const { threadId } = useLocalSearchParams<{ threadId?: string }>();
  return <Redirect href={{ pathname: "/chat", params: { mode: "inbox", thread: threadId } }} />;
}

export function MessagesScreen({ workspaceThread, embedded, onBack, onThread, onMissingThread,
  conversationOnly, onReturnToAgent, returnPending, returnError }: {
  workspaceThread?: string; embedded?: boolean; onBack?: () => void; onThread?: (id: string) => void;
  onMissingThread?: (id: string) => void; conversationOnly?: boolean; onReturnToAgent?: () => void;
  returnPending?: boolean; returnError?: string;
} = {}) {
  const { user, isAuthenticated } = useAuth();
  const { foreground, online, subscribe, connectionEpoch, unread, showThread, isThreadVisible, reconcileRead, forgetUnread, refreshUnread } = useChatRealtime();
  const focused = useIsFocused();
  const router = useRouter();
  const routeParams = useLocalSearchParams<{ threadId?: string }>();
  const threadId = workspaceThread || routeParams.threadId;
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [documentKind, setDocumentKind] = useState<ChatDocumentKind>();
  const [dismissedRequest, setDismissedRequest] = useState("");
  const [retained, setRetained] = useState<DirectTurn>();
  const draftStorageKey = (id: string) => `direct-chat:draft:${user?.id}:${id}`;
  const retryStorageKey = (id: string) => `direct-chat:retry:${user?.id}:${id}`;
  const selectedRef = useRef<string | null>(null);
  const readMarker = useRef("");
  const sendLock = useRef(false);
  const inboxRequest = useRef(0);
  const threadRequest = useRef(0);
  const missing = useRef(onMissingThread);
  const draftEditing = useRef(false);
  const attachment = useChatAttachmentDraft(JSON.stringify([user?.id, selectedId]));
  const chatScroll = useChatScroll(selectedId);
  useEffect(() => { missing.current = onMissingThread; }, [onMissingThread]);

  const loadInbox = useCallback(async () => {
    const request = ++inboxRequest.current;
    const identity = authService.getIdentityVersion();
    const result = await chatService.getDealerInbox();
    if (request !== inboxRequest.current || identity !== authService.getIdentityVersion()) return;
    if (result.success && Array.isArray(result.data)) {
      setThreads((current) => result.data!.map((entry) => {
        const known = current.find((row) => row.id === entry.id);
        if (known?.lastMessage && Date.parse(known.lastMessage.at) > Date.parse(entry.lastMessage?.at || entry.lastActivityAt || "")) {
          return { ...entry, lastMessage: known.lastMessage };
        }
        return entry;
      }));
      setError("");
    } else setError(result.error || "Your inbox could not be loaded.");
    setLoading(false);
  }, []);

  const loadThread = useCallback(async (id: string) => {
    const load = ++threadRequest.current;
    const identity = authService.getIdentityVersion();
    const response = await chatService.getSession(id);
    if (selectedRef.current !== id || threadRequest.current !== load || identity !== authService.getIdentityVersion()) return;
    if (response.success && response.data) {
      if (response.data.agentActive !== false && !isDirectChat(response.data)) {
        setThread(null);
        setError("Open this conversation in the assistant.");
      } else {
        const next = response.data;
        setThread((old) => {
          if (old?.id !== id) return next;
          const latest = next.messages?.at(-1);
          const fresh = old.messages?.filter((message) => !latest || message.timestamp >= latest.timestamp) || [];
          return { ...next, messages: mergeChatMessages(next.messages ?? [], fresh) };
        });
        setError("");
      }
    } else {
      setError(response.error || "This conversation could not be loaded.");
      if (response.status === 404) {
        forgetUnread(id);
        setThread(null);
        missing.current?.(id);
      }
    }
    setLoading(false);
  }, [forgetUnread]);

  const selectThread = useCallback((id: string | null) => {
    readMarker.current = "";
    draftEditing.current = false;
    selectedRef.current = id;
    setSelectedId(id);
    setThread(null);
    setSending(false);
    setDraft("");
    setRetained(undefined);
    setDocumentKind(undefined);
    setDismissedRequest("");
    setError("");
    if (id) setLoading(true);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      selectThread(null);
      setThreads([]);
      setPickerOpen(false);
      return;
    }
    if (threadId && selectedRef.current !== threadId) selectThread(threadId);
  }, [isAuthenticated, user?.id, threadId, selectThread]);

  useEffect(() => {
    if (!focused || !foreground || !online || !isAuthenticated) return;
    if (threadId && selectedId !== threadId) return;
    const refresh = () => {
      const id = selectedRef.current;
      if (id) void loadThread(id);
      else if (!conversationOnly) void loadInbox();
    };
    refresh();
    const interval = setInterval(refresh, 30_000);
    return () => clearInterval(interval);
  }, [focused, foreground, online, isAuthenticated, connectionEpoch, loadInbox, loadThread, selectedId, threadId, conversationOnly]);

  useEffect(() => {
    if (!selectedId || !thread || !focused || !foreground) return;
    return showThread(selectedId);
  }, [selectedId, thread?.id, focused, foreground, showThread, thread]);

  const latestMessage = thread?.messages?.at(-1);
  useEffect(() => {
    if (!thread?.id || !selectedId || !focused || !foreground || !online) return;
    const marker = `${selectedId}:${latestMessage?.id ?? ""}`;
    if (readMarker.current === marker) return;
    const timer = setTimeout(() => {
      if (selectedRef.current !== selectedId || !isThreadVisible(selectedId)) return;
      const identity = authService.getIdentityVersion();
      readMarker.current = marker;
      void chatService.markRead(selectedId, latestMessage?.timestamp).then((result) => {
        if (identity !== authService.getIdentityVersion()) return;
        if (result.success) reconcileRead(selectedId, result.data?.lastReadAt || latestMessage?.timestamp);
        else if (readMarker.current === marker) readMarker.current = "";
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [thread?.id, selectedId, latestMessage?.id, latestMessage?.timestamp, focused, foreground, online, isThreadVisible, reconcileRead]);

  useEffect(() => {
    if (!focused || !foreground || !isAuthenticated) return;
    return subscribe((event) => {
      if (event.type === "dealer_handoff") {
        if (!selectedRef.current) void loadInbox();
        return;
      }
      if (event.type !== "direct_message") return;
      const { threadId: id, message } = event;
      if (selectedRef.current === id) {
        if (thread?.id !== id) void loadThread(id);
        setThread((current) => current?.id === id ? { ...current, messages: mergeChatMessages(current.messages || [], [message]) } : current);
      }
      setThreads((current) => current.map((entry) => entry.id === id &&
          (!entry.lastMessage || Date.parse(entry.lastMessage.at) <= Date.parse(message.timestamp)) ? {
        ...entry, lastActivityAt: message.timestamp,
        lastMessage: { text: message.text || (message.type === "document" ? "Document" : "Photo"), at: message.timestamp, sender: message.sender },
      } : entry));
      if (!selectedRef.current && !threads.some((entry) => entry.id === id)) void loadInbox();
    });
  }, [focused, foreground, isAuthenticated, loadInbox, loadThread, subscribe, thread?.id, threads]);

  useEffect(() => {
    if (!user?.id || !selectedId) return;
    let active = true;
    const account = user.id;
    void AsyncStorage.multiGet([`direct-chat:draft:${account}:${selectedId}`, `direct-chat:retry:${account}:${selectedId}`,
      `direct-chat:document-dismissed:${account}:${selectedId}`]).then((values) => {
      if (!active) return;
      const [draft, pending, dismissed] = values.map((entry) => entry[1]);
      if (draft && !draftEditing.current) setDraft(draft);
      if (dismissed) setDismissedRequest(dismissed);
      if (pending) {
        try { setRetained(JSON.parse(pending)); } catch {}
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [user?.id, selectedId]);

  const saveDraft = (value: string) => {
    draftEditing.current = true;
    setDraft(value);
    if (selectedId && user?.id) {
      const key = draftStorageKey(selectedId);
      void (value ? AsyncStorage.setItem(key, value) : AsyncStorage.removeItem(key)).catch(() => {});
    }
  };

  useEffect(() => {
    if (!retained || !thread || thread.id !== selectedId || !thread.messages?.some((message) => message.id === retained.id)) return;
    setRetained(undefined);
    void AsyncStorage.removeItem(`direct-chat:retry:${user?.id}:${selectedId}`).catch(() => {});
    setDraft((current) => current.trim() === retained.text ? "" : current);
    void AsyncStorage.getItem(`direct-chat:draft:${user?.id}:${selectedId}`).then((current) => {
      if (current?.trim() === retained.text) return AsyncStorage.removeItem(`direct-chat:draft:${user?.id}:${selectedId}`);
    }).catch(() => {});
  }, [retained, selectedId, thread, user?.id]);

  const send = async (retry?: DirectTurn, existingDocument?: ChatListingDocument) => {
    const text = retry?.text ?? (existingDocument ? "" : draft.trim());
    const file = retry || existingDocument ? undefined : attachment.file;
    const attached = retry?.attachment ?? (existingDocument ? { media_url: existingDocument.url, type: "document" } : undefined);
    if (!selectedId || !thread || (!text && !file && !attached) || !online || returnPending || sendLock.current || attachment.picking) return;
    const identity = authService.getIdentityVersion();
    const current = () => selectedRef.current === selectedId && identity === authService.getIdentityVersion();
    sendLock.current = true;
    setSending(true);
    setError("");
    try {
      const uploaded = attached ?? (file ? await attachment.upload(file, Boolean(documentKind)) : undefined);
      if (!current()) return;
      const same = retained?.text === text && retained.attachment?.media_url === uploaded?.media_url;
      const turn = retry ?? { id: same ? retained!.id : randomUUID(), text, attachment: uploaded };
      await AsyncStorage.setItem(retryStorageKey(selectedId), JSON.stringify(turn));
      if (!current()) return;
      setRetained(turn);

      const sellerCopy = thread.counterpartyRole === "buyer" || (!thread.counterpartyRole && user?.userType === "dealer");
      if (thread.agentActive && !sellerCopy) {
        const connected = await assistantService.connectDealer(selectedId);
        if (!current()) return;
        if (!connected.success || connected.data?.buyerThreadId !== selectedId) {
          await loadThread(selectedId);
          if (current()) setError(connected.error || "Could not reconnect to the dealer.");
          return;
        }
        setThread((old) => old && { ...old, agentActive: false });
      }
      const result = await chatService.sendDirectMessage(selectedId, text, turn.id, uploaded);
      if (!current()) return;
      if (!result.success) {
        await loadThread(selectedId);
        if (current()) setError(result.error || "Message could not be sent. Your draft is still here.");
        return;
      }
      if (result.data) {
        const sent = result.data;
        setThread((old) => old?.id === selectedId ? { ...old, messages: mergeChatMessages(old.messages || [], [sent]) } : old);
      } else void loadThread(selectedId);
      chatScroll.follow();
      setRetained(undefined);
      void AsyncStorage.removeItem(retryStorageKey(selectedId)).catch(() => {});
      if (!existingDocument && draft.trim() === text) saveDraft("");
      if (file || (retry && attachment.file)) attachment.clear();
      setDocumentKind(undefined);
    } catch (failure) {
      if (current()) setError(failure instanceof Error ? failure.message : "Could not send the attachment.");
    } finally {
      sendLock.current = false;
      if (current()) setSending(false);
    }
  };

  const pickDocument = async (kind?: ChatDocumentKind) => {
    if (await attachment.pick({ multiple: false, imagesOnly: !kind })) setDocumentKind(kind);
  };

  const inboxRows = [...threads].sort((a, b) => Date.parse(b.lastMessage?.at || b.lastActivityAt || "") - Date.parse(a.lastMessage?.at || a.lastActivityAt || ""));
  const requests = thread?.counterpartyRole === "buyer" ? pendingDocuments(thread.messages ?? []) : [];
  const lastRequest = thread?.messages?.findLast((message) => requests.some(([, id]) => id === message.id));
  const dismissedIndex = thread?.messages?.findIndex((message) => message.id === dismissedRequest) ?? -1;
  const showDocuments = Boolean(lastRequest && (thread?.messages?.findIndex((message) => message.id === lastRequest.id) ?? -1) > dismissedIndex);

  if (!isAuthenticated) {
    return <AuthPromptCard title="Your conversations" subtitle="Sign in to reply to buyers or pick up your conversation with a dealer." />;
  }

  return (
    <ChatKeyboardView embedded={embedded} style={{ backgroundColor: "#F6F7F3" }}>
      {selectedId ? (
        <View className="w-full max-w-[760px] self-center px-4 pb-2 bg-white border-b border-slate-200">
          {!conversationOnly ? <View className="self-start">
            <Button title="Back to messages" variant="ghost" leftIcon="arrow-back" onPress={() => { if (onBack) onBack(); else router.setParams({ threadId: undefined }); selectThread(null); void loadInbox(); }} />
          </View> : null}
          <Text accessibilityRole="header" className="text-slate-950 text-lg font-extrabold">{thread?.counterpartyName || "Conversation"}</Text>
          <Text className="text-market-muted">Direct conversation{thread?.listingTitle ? ` · ${thread.listingTitle}` : ""}</Text>
        </View>
      ) : null}
      <ScrollView style={{ flex: 1, minHeight: 0 }} ref={chatScroll.ref} onLayout={chatScroll.onViewportLayout} onContentSizeChange={chatScroll.onContentSizeChange} onScroll={chatScroll.onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", padding: 18 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => {
          setLoading(true);
          if (selectedId) void loadThread(selectedId);
          else { void loadInbox(); void refreshUnread(); }
        }} />}
      >
        {!selectedId ? <Text accessibilityRole="header" className="text-slate-950 text-3xl font-black mt-2 mb-4">Messages</Text> : null}
        {!selectedId ? (
          <View className="self-start flex-row gap-2 mb-4">
            <Button title="New message" variant="secondary" leftIcon="add" onPress={() => setPickerOpen(true)} />
            <Button title="Assistant" variant="ghost" onPress={() => router.navigate("/(drawer)/(tabs)/Assistant")} />
          </View>
        ) : null}
        {thread && onReturnToAgent ? <View className="self-start mb-3">
          <Button title="Return to agent" variant="ghost" size="sm" disabled={sending || !online} loading={returnPending} onPress={onReturnToAgent} />
        </View> : null}
        {returnError ? <Text accessibilityRole="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{returnError}</Text> : null}
        {!online ? <Text accessibilityRole="alert" className="rounded-xl bg-amber-50 p-3 text-amber-950">You’re offline. Your draft is saved.</Text> : null}
        {loading && !thread ? <Text accessibilityLiveRegion="polite" className="text-sm text-slate-600 mb-3">Loading messages…</Text> : null}
        {error ? (
          <View className="mb-3">
            <Text accessibilityRole="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</Text>
            {!thread ? <Button title="Retry messages" variant="ghost" onPress={() => selectedId ? void loadThread(selectedId) : void loadInbox()} /> : null}
          </View>
        ) : null}
        {thread && !thread.messages?.length ? (
          <Text className="text-sm text-slate-600">Write the first message below.</Text>
        ) : null}

        {selectedId ? thread?.messages?.map((message) => {
          const sender = senderOf(message);
          const warning = sender === "counterparty" && thread.counterpartyRole === "dealer" ? flagWarning(message.flags) : undefined;
          return (
            <View key={message.id} className={`max-w-[85%] rounded-2xl px-4 py-3 mb-2 gap-2 ${sender === "self" ? "self-end bg-blue-700" : "self-start bg-white border border-slate-200"}`}>
              {message.text ? (sender === "agent" ? <AssistantReply text={message.text} /> : <Text className={sender === "self" ? "text-white" : "text-slate-800"}>{message.text}</Text>) : null}
              {message.media_url ? <ChatDocument url={message.media_url} type={message.type} label={message.shared_document?.label ? `Open ${message.shared_document.label}` : undefined} /> : null}
              {warning ? <Text className="rounded-lg bg-amber-50 p-2 text-amber-900 text-xs">{warning}</Text> : null}
              <Text className={sender === "self" ? "text-blue-100 text-xs" : "text-slate-500 text-xs"}>{formatRelativeTime(message.timestamp)}</Text>
            </View>
          );
        }) : inboxRows.map((entry) => (
          <Pressable key={entry.id} accessibilityRole="button" onPress={() => { selectThread(entry.id); onThread?.(entry.id); }} className="flex-row items-center gap-3 bg-white border border-slate-200 p-4 rounded-2xl mb-2">
            <Ionicons name="chatbubble-ellipses-outline" size={23} color="#1D4ED8" />
            <View className="flex-1">
              <Text className="font-extrabold text-slate-900">{entry.counterpartyName || entry.title || "Conversation"}</Text>
              <Text numberOfLines={1} className="text-slate-600 mt-1">{entry.lastMessage?.text || entry.title || "Open conversation"}</Text>
              {entry.listingTitle ? <Text numberOfLines={1} className="text-market-muted">{entry.listingTitle}</Text> : null}
            </View>
            {entry.lastActivityAt ? <Text className="text-xs text-slate-500">{formatRelativeTime(entry.lastActivityAt)}</Text> : null}
            {unread[entry.id]?.unreadCount ? <Badge label={String(unread[entry.id].unreadCount)} tone="info" /> : unread[entry.id]?.neverOpened ? <Badge label="New" tone="info" /> : null}
          </Pressable>
        ))}

        {!selectedId && !loading && !error && !threads.length ? (
          <EmptyState icon="chatbubbles-outline" title="No conversations yet" description="Messages about vehicle listings appear here." />
        ) : null}
        {showDocuments ? <View className="rounded-2xl bg-white border border-market-line p-4 gap-2">
          <Text className="font-bold text-market-ink">Documents requested by the buyer</Text>
          {requests.map(([kind]) => (
            <View key={kind} className="gap-2">
              <Text className="text-sm font-semibold text-market-ink">{documentLabels[kind]}</Text>
              <View className="flex-row flex-wrap gap-2">
                {(thread?.listingDocuments ?? []).filter((doc) => kind === "papers" || (kind === "rc" ? doc.kind === "rc" : doc.kind === "supporting")).map((doc) => (
                  <Button key={doc.id} title={`Share ${doc.label}`} variant="secondary" size="sm" disabled={sending} onPress={() => void send(undefined, doc)} />
                ))}
                <Button title={`Upload ${documentLabels[kind]}`} size="sm" disabled={sending || attachment.picking}
                  onPress={() => void pickDocument(kind)} />
              </View>
            </View>
          ))}
          <Button title="Not now" variant="ghost" size="sm" onPress={() => {
            if (!lastRequest || !selectedId) return;
            setDismissedRequest(lastRequest.id);
            if (user?.id) void AsyncStorage.setItem(`direct-chat:document-dismissed:${user.id}:${selectedId}`, lastRequest.id).catch(() => {});
          }} />
        </View> : null}
      </ScrollView>
      {chatScroll.awayFromLatest && selectedId && thread ? (
        <View className="self-end px-4 py-1">
          <Button title="Latest messages" size="sm" variant="secondary" rightIcon="arrow-down" onPress={chatScroll.jumpToLatest} />
        </View>
      ) : null}
      {thread ? (
        <View className="w-full max-w-[760px] self-center gap-2 p-4 border-t border-slate-200 bg-white">
          <ChatAttachmentPicker label="Attach photo" fileName={attachment.files.length > 1 ? `${attachment.files.length} attachments` : attachment.file?.name} error={attachment.error} disabled={sending || returnPending || !online} picking={attachment.picking}
            onPick={() => void pickDocument()} onRemove={() => { attachment.clear(); setDocumentKind(undefined); }} />
          {attachment.file && documentKind ? <Text className="text-sm text-market-muted">Private document</Text> : null}
          <View className="self-start"><Button title="Attach private document" size="sm" variant="ghost"
            disabled={sending || returnPending || !online || attachment.picking} onPress={() => void pickDocument("papers")} /></View>
          {retained ? <Button title="Retry last message" size="sm" variant="secondary" disabled={sending || returnPending || !online} onPress={() => void send(retained)} /> : null}
          <View className="flex-row gap-2">
            <TextInput editable={!sending && !returnPending} accessibilityLabel="Message" value={draft} multiline style={{ minHeight: 46, maxHeight: 120, paddingVertical: 8 }} onChangeText={saveDraft} maxLength={4000} placeholder="Write a message" placeholderTextColor="#52615A" className="flex-1 min-w-0 bg-slate-50 rounded-xl border border-slate-200 px-4 text-slate-900" />
            <Button title="Send" loading={sending} disabled={!online || returnPending || attachment.picking || (!draft.trim() && !attachment.file)} onPress={() => void send()} />
          </View>
        </View>
      ) : null}
      {pickerOpen ? (
        <NewMessagePicker userId={user?.id} onClose={() => setPickerOpen(false)} onSelect={(id) => {
          setPickerOpen(false);
          selectThread(id);
          onThread?.(id);
        }} />
      ) : null}
    </ChatKeyboardView>
  );
}
