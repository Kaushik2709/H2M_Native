import { useEffect, useRef, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { randomUUID } from "expo-crypto";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { ChatAttachmentPicker } from "@/components/chat/ChatAttachmentPicker";
import { ChatDocument } from "@/components/chat/ChatDocument";
import { useChatScroll } from "@/hooks/useChatScroll";
import { useChatAttachmentDraft } from "@/hooks/useChatAttachmentDraft";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/contexts/AuthContext";
import { assistantService } from "@/services/assistant.service";
import type { ChatThread } from "@/types";

export default function AssistantScreen() {
  const { user, isAuthenticated } = useAuth();
  const focused = useIsFocused();
  const { listingId, threadId } = useLocalSearchParams<{ listingId?: string; threadId?: string }>();
  const router = useRouter();
  const [session, setSession] = useState<ChatThread | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingSession, setLoadingSession] = useState(Boolean(threadId));
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState("");
  const pending = useRef<{ thread: string; text: string; messageId: string; mediaUrl?: string } | null>(null);
  const sendGeneration = useRef(0);
  const attachment = useChatAttachmentDraft(JSON.stringify([user?.id, threadId, listingId]));
  const chatScroll = useChatScroll(session?.id);

  useEffect(() => {
    setSession(null);
    setDraft("");
    setError("");
    setBusy(false);
    pending.current = null;
    return () => { sendGeneration.current += 1; };
  }, [isAuthenticated, user?.id, threadId, listingId]);

  useEffect(() => {
    if (!focused) return;
    if (!isAuthenticated || !threadId) {
      setLoadingSession(false);
      return;
    }
    let active = true;
    setLoadingSession(true);
    void assistantService.loadSession(threadId).then((result) => {
      if (!active) return;
      if (result.success && result.data) {
        setSession(result.data);
        setError("");
      } else setError(result.error || "The conversation could not be loaded.");
      setLoadingSession(false);
    });
    return () => { active = false; };
  }, [focused, isAuthenticated, threadId, loadAttempt]);

  if (!isAuthenticated) {
    return <AuthPromptCard title="Hand2Mart Assistant" subtitle="Sign in to ask about vehicles and continue previous conversations." />;
  }

  const paused = session?.agentActive === false;
  const dealerCopy = session?.counterpartyRole === "buyer";
  const threadUnavailable = Boolean(threadId && !session);
  const showMessages = (id: string) =>
    router.navigate({ pathname: "/(drawer)/(tabs)/Messages", params: { threadId: id } });

  const send = async (retry?: ChatThread["retryMessage"]) => {
    const text = retry?.text ?? draft.trim();
    const retryMedia = retry?.extra?.media_url;
    if (busy || loadingSession || threadUnavailable || paused || attachment.picking || (!text && !(retry ? retryMedia : attachment.file))) return;

    const generation = sendGeneration.current;
    const current = () => sendGeneration.current === generation;
    setBusy(true);
    setError("");
    try {
      let thread = session;
      if (!thread) {
        const result = await assistantService.createSession(listingId);
        if (!current()) return;
        if (!result.success || !result.data?.id) {
          setError(result.error || "Could not start a conversation.");
          return;
        }
        thread = result.data;
        setSession(thread);
        if (thread.agentActive === false) return;
      }

      const uploaded = retry
        ? retryMedia ? { media_url: retryMedia, type: retry.extra?.type || "image" } : undefined
        : await attachment.upload();
      if (!current()) return;
      const mediaUrl = uploaded?.media_url;
      const saved = thread.retryMessage;
      const savedTurn = retry || (saved?.text === text && saved.extra?.media_url === mediaUrl ? saved : undefined);
      const previous = pending.current;
      const sameDraft = previous?.thread === thread.id && previous.text === text && previous.mediaUrl === mediaUrl;
      const messageId = savedTurn?.messageId ?? (sameDraft ? previous.messageId : randomUUID());
      pending.current = { thread: thread.id, text, mediaUrl, messageId };
      const result = await assistantService.sendTurn(thread.id, text, messageId, listingId, uploaded);
      if (!current()) return;
      if (result.success && result.data?.thread) {
        chatScroll.follow();
        setSession(result.data.thread);
        if (!retry || sameDraft) {
          setDraft((draftText) => draftText.trim() === text ? "" : draftText);
          attachment.clear();
        }
        pending.current = null;
      } else {
        const latest = await assistantService.loadSession(thread.id);
        if (!current()) return;
        if (result.code === "agent_paused" || result.error?.includes("connected directly to the dealer")) {
          setSession(latest.success && latest.data ? latest.data : { ...thread, agentActive: false });
        } else {
          if (latest.success && latest.data) setSession(latest.data);
          setError(result.error || "The assistant could not reply. You can retry your message.");
        }
      }
    } catch (failure) {
      if (current()) setError(failure instanceof Error ? failure.message : "Could not send the attachment.");
    } finally {
      if (current()) setBusy(false);
    }
  };

  const switchMode = async (connect: boolean) => {
    if (!session || busy || loadingSession) return;
    setBusy(true);
    setError("");
    try {
      if (connect) {
        const response = await assistantService.connectDealer(session.id);
        if (response.success && response.data?.buyerThreadId) {
          setSession({ ...session, agentActive: false });
          showMessages(response.data.buyerThreadId);
        } else setError(response.error || "Could not connect to the seller.");
      } else {
        const response = await assistantService.resumeAgent(session.id);
        if (response.success && response.data) {
          const loaded = await assistantService.loadSession(session.id);
          setSession(loaded.success && loaded.data ? loaded.data : { ...session, ...response.data });
        } else setError(response.error || "Could not resume the assistant.");
      }
    } finally { setBusy(false); }
  };

  return (
    <View className="flex-1 bg-[#F6F7F3]">
      <ScrollView ref={chatScroll.ref} onContentSizeChange={chatScroll.onContentSizeChange} onScroll={chatScroll.onScroll} scrollEventThrottle={16} contentContainerStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", padding: 18, gap: 12 }} keyboardShouldPersistTaps="handled">
        {loadingSession ? <Text accessibilityLiveRegion="polite" className="text-slate-600">Loading conversation…</Text> :
          !session && !threadUnavailable ? <Text className="text-slate-600">Ask about a vehicle, or describe what you’re looking for.</Text> : null}
        {session?.messages?.map((message) => (
          <View key={message.id} className={`p-3 gap-2 max-w-[90%] rounded-2xl ${message.sender === "self" ? "bg-blue-700 self-end" : "bg-white self-start"}`}>
            {message.text ? <Text selectable className={message.sender === "self" ? "text-white" : "text-slate-900"}>{message.text}</Text> : null}
            {message.media_url ? <ChatDocument url={message.media_url} type={message.type} /> : null}
          </View>
        ))}
        {error ? <Text accessibilityRole="alert" className="text-red-800 bg-red-50 p-3 rounded-xl">{error}</Text> : null}
        {!paused && session?.retryMessage ? (
          <Button title="Retry saved message" variant="secondary" disabled={busy || loadingSession} onPress={() => void send(session.retryMessage)} />
        ) : null}
        {threadUnavailable && !loadingSession ? <Button title="Retry conversation" variant="secondary" onPress={() => setLoadAttempt((attempt) => attempt + 1)} /> : null}
        {session && paused ? (
          <View className="gap-2 rounded-2xl bg-white border border-slate-200 p-4">
            <Text className="text-sm text-slate-700">{dealerCopy
              ? "This conversation stays in Messages so you can reply to the buyer."
              : "You’re messaging the seller directly. Resume the assistant to ask a question here."}</Text>
            {!dealerCopy ? <Button title="Resume assistant" loading={busy} disabled={loadingSession} onPress={() => void switchMode(false)} /> : null}
            <Button title={dealerCopy ? "Open buyer conversation" : "Open seller conversation"} variant="secondary" disabled={busy} onPress={() => showMessages(session.id)} />
          </View>
        ) : session && (session.listingId || listingId) ? <Button title="Connect to seller" variant="secondary" disabled={busy || loadingSession} onPress={() => void switchMode(true)} /> : null}
      </ScrollView>
      {!dealerCopy && !threadUnavailable ? (
        <View className="w-full max-w-[760px] self-center gap-2 p-4 border-t border-slate-200 bg-white">
          {!paused ? (
            <ChatAttachmentPicker fileName={attachment.file?.name} error={attachment.error} disabled={busy || loadingSession} picking={attachment.picking}
              onPick={() => void attachment.pick()} onRemove={attachment.clear} />
          ) : null}
          <View className="flex-row gap-2">
            <TextInput accessibilityLabel="Ask an assistant question" placeholder="Ask a question" value={draft}
              onChangeText={setDraft} editable={!busy && !loadingSession && !paused} maxLength={12000} className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3 text-slate-900" />
            <Button title="Send" loading={busy && !paused} disabled={(!draft.trim() && !attachment.file) || attachment.picking || paused || loadingSession} onPress={() => void send()} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
