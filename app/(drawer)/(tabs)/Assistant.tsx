import {AgentNotes,Bubble,Typing} from "@/components/chat/MessageContent";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { Redirect, useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "expo-crypto";
import { AuthPromptCard } from "@/components/AuthPromptCard";
import { ChatAttachmentPicker } from "@/components/chat/ChatAttachmentPicker";
import { AssistantReply } from "@/components/chat/AssistantReply";
import { ChatKeyboardView } from "@/components/chat/ChatKeyboardView";
import { ChatQuickStart } from "@/components/chat/ChatQuickStart";
import { ChatListingCards } from "@/components/chat/ChatReplyActions";
import { ChatDocument } from "@/components/chat/ChatDocument";
import { useChatScroll } from "@/hooks/useChatScroll";
import { useChatAttachmentDraft } from "@/hooks/useChatAttachmentDraft";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/contexts/AuthContext";
import { assistantService, mergeTurnMessages, type AssistantAction } from "@/services/assistant.service";
import { authService } from "@/services/auth.service";
import { chatService } from "@/services/chat.service";
import type { ChatThread, ChatMessage, Vehicle } from "@/types";
import { chatItems, isSellerThread, isDepositShortcut, quickReplies, senderOf } from "@/utils/chat";
import { TradeVerificationDialog } from "@/components/profile/DealerVerification";
import { MessagesScreen } from "./Messages";
import { useChatRealtime } from "@/contexts/ChatRealtimeContext";
import { kycService, dealerVerificationStatus } from "@/services/kyc.service";
import { vehicleService } from "@/services/vehicle.service";
import { paymentService } from "@/services/payment.service";

type Retry = NonNullable<ChatThread["retryMessage"]> & { error?: string };
const sendStorageKey = (userId: string, thread: string) => `assistant:retry:${userId}:${thread}`;

type AssistantRoute = { listingId?: string; threadId?: string; prefill?: string; entryId?: string };

export default function AssistantEntry() {
  const params = useLocalSearchParams<AssistantRoute>();
  return <Redirect href={{ pathname: "/chat", params: { mode: "assistant", listing: params.listingId, thread: params.threadId, prefill: params.prefill } }} />;
}
export function AssistantScreen({ workspace, onThread, onOpenMessages, onHistoryChanged, onPrefillSent, onMissingThread, initialActions }: {
  workspace: AssistantRoute; onThread: (id: string) => void; onOpenMessages: (id: string) => void;
  onHistoryChanged: () => void; onPrefillSent: (id: string, actions?: AssistantAction[]) => void;
  onMissingThread: (id: string) => void; initialActions?: AssistantAction[];
}) {
  const { user, isAuthenticated } = useAuth();
  const focused = useIsFocused();
  const router = useRouter();
  const { connectionEpoch, forgetUnread, subscribe, foreground, online } = useChatRealtime();
  const { listingId, threadId, prefill, entryId } = workspace;
  const autoOpener = Boolean(!threadId && prefill && entryId);
  const [session, setSession] = useState<ChatThread | null>(null);
  const [actions, setActions] = useState<AssistantAction[]>(initialActions || []);
  const [draft, setDraft] = useState("");
  const draftText = useRef("");
  const draftRevision = useRef(0);
  const [draftReady, setDraftReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingSession, setLoadingSession] = useState(Boolean(threadId));
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState("");
  const [optimistic, setOptimistic] = useState<ChatMessage>();
  const [ownedListing, setOwnedListing] = useState<Vehicle>();
  const [tradeStatus, setTradeStatus] = useState<ReturnType<typeof dealerVerificationStatus>>();
  const [tradeOpen, setTradeOpen] = useState(false);
  const [localRetry, setLocalRetry] = useState<Retry>();
  const [connectionLost, setConnectionLost] = useState(false);
  const tradePrompted = useRef<string | undefined>(undefined);
  const openerSent = useRef(false);
  const sendLock = useRef(false);
  const [depositsOffered, setDepositsOffered] = useState(false);
  const pending = useRef<{ thread: string; text: string; messageId: string; mediaUrl?: string; listingId?: string } | null>(null);
  const sendGeneration = useRef(0);
  const visible = useRef(focused);
  useEffect(() => {
    visible.current = focused;
    return () => { visible.current = false; };
  }, [focused]);
  const handoffAttempt = useRef<{ key: string; id: string } | undefined>(undefined);
  const missing = useRef(onMissingThread);
  useEffect(() => { missing.current = onMissingThread; }, [onMissingThread]);
  const attachment = useChatAttachmentDraft(JSON.stringify([user?.id, threadId, listingId]));
  const chatScroll = useChatScroll(session?.id);
  useEffect(() => {
    if (!isAuthenticated || !focused) return;
    let active = true;
    setDepositsOffered(false);
    void paymentService.getConfig().then((result) => {
      if (active) setDepositsOffered(result.success && (result.data?.bookingDeposits === "live" || result.data?.bookingDeposits === "demo"));
    });
    return () => { active = false; };
  }, [isAuthenticated, focused]);

  const draftKey = user?.id ? `assistant:draft:${user.id}:${threadId || listingId || "new"}` : undefined;
  const saveDraft = useCallback((text: string) => {
    draftRevision.current += 1;
    draftText.current = text;
    setDraft(text);
    if (draftKey) void (text.trim() ? AsyncStorage.setItem(draftKey, text) : AsyncStorage.removeItem(draftKey)).catch(() => {});
  }, [draftKey]);

  useEffect(() => {
    setSession(null);
    draftText.current = autoOpener ? "" : prefill || "";
    setDraft(draftText.current);
    setError("");
    setBusy(false);
    pending.current = null;
    sendLock.current = false;
    openerSent.current = false;
    setLocalRetry(undefined);
    setOptimistic(undefined);
    return () => { sendGeneration.current += 1; };
  }, [isAuthenticated, user?.id, threadId, listingId, prefill, autoOpener]);

  useEffect(() => {
    let active = true;
    setDraftReady(false);
    const revision = draftRevision.current;
    if (draftKey) void AsyncStorage.getItem(draftKey).then((saved) => {
      if (active && draftRevision.current === revision && !prefill && saved) {
        draftText.current = saved;
        setDraft(saved);
      }
    }).catch(() => {}).finally(() => { if (active) setDraftReady(true); });
    else setDraftReady(true);
    return () => { active = false; };
  }, [draftKey, prefill]);

  useEffect(() => {
    if (!focused || !foreground || !online) return;
    if (!isAuthenticated || !threadId) {
      setLoadingSession(false);
      return;
    }
    let active = true;
    setLoadingSession(true);
    void Promise.all([
      assistantService.loadSession(threadId),
      user?.id ? AsyncStorage.getItem(sendStorageKey(user.id, threadId)).catch(() => null) : null,
    ]).then(([result, stored]) => {
      if (!active || sendLock.current) { if (active) setLoadingSession(false); return; }
      if (result.success && result.data) {
        setSession(result.data);
        setError("");
        setConnectionLost(false);
        if (stored) {
          try {
            const saved: Retry = JSON.parse(stored);
            const handled = result.data.messages?.some((message) => message.id === saved.messageId) && !result.data.pendingReply && !result.data.retryMessage;
            if (!handled) {
              setLocalRetry(saved);
              setError(saved.error || "The previous message may need to be retried.");
            }
            else if (user?.id) void AsyncStorage.removeItem(sendStorageKey(user.id, threadId)).catch(() => {});
          } catch {}
        }
      } else {
        if (result.status === 404) {
          forgetUnread(threadId);
          missing.current(threadId);
        }
        setConnectionLost(result.code === "network_unavailable");
        setError(result.error || "The conversation could not be loaded.");
      }
      setLoadingSession(false);
    });
    return () => { active = false; };
  }, [focused, foreground, online, isAuthenticated, threadId, user?.id, loadAttempt, connectionEpoch, forgetUnread]);

  const pendingThread = session?.pendingReply ? session.id : undefined;
  const pollThread = pendingThread || (connectionLost ? session?.id || threadId : undefined);
  useEffect(() => {
    if (!focused || !foreground || !online || !pollThread || busy || loadingSession) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      const result = await assistantService.loadSession(pollThread);
      if (!active) return;
      setConnectionLost(result.code === "network_unavailable");
      if (result.success && result.data) {
        setSession(result.data);
        const saved = localRetry;
        if (saved && !result.data.pendingReply && !result.data.retryMessage &&
          result.data.messages?.some((message) => message.id === saved.messageId)) {
          setLocalRetry(undefined);
          if (draftText.current.trim() === saved.text) saveDraft("");
          setError("");
          if (user?.id) void AsyncStorage.removeItem(sendStorageKey(user.id, pollThread)).catch(() => {});
        }
      }
      if (!result.success || result.data?.pendingReply) timer = setTimeout(refresh, Math.max(3000, (result.retryAfter || 0) * 1000));
    };
    timer = setTimeout(refresh, 3000);
    return () => { active = false; clearTimeout(timer); };
  }, [focused, foreground, online, pollThread, busy, loadingSession, localRetry, saveDraft, user?.id]);

  const paused = session?.agentActive === false;
  const state = session?.engineState;
  const seller = isSellerThread(session, prefill);
  const documentStep = state === "seller_collect_documents";
  const retryTurn = localRetry && (!session?.retryMessage || localRetry.messageId === session.retryMessage.messageId) ? localRetry : session?.retryMessage;
  useEffect(() => {
    if (!seller || !focused || !foreground) return;
    let active = true;
    const refresh = () => { void kycService.getDealerMe().then((result) => {
      if (active && result.success) setTradeStatus(dealerVerificationStatus(result.data));
    }); };
    refresh();
    const unsubscribe = subscribe((event) => { if (event.type === "dealer_verification") refresh(); });
    return () => { active = false; unsubscribe(); };
  }, [seller, focused, foreground, subscribe, connectionEpoch]);
  useEffect(() => {
    if (state === "seller_collect_trade" && session?.id && session.id !== tradePrompted.current) {
      tradePrompted.current = session.id;
      setTradeOpen(true);
    }
  }, [session?.id, state]);
  const sellerListingId = seller ? session?.listingId : undefined;
  useEffect(() => {
    if (!sellerListingId || !focused || !foreground) return;
    let active = true;
    void vehicleService.getVehicleById(sellerListingId, true).then((result) => {
      if (active) setOwnedListing(result.success && result.data?.ownerId === user?.id ? result.data : undefined);
    });
    return () => { active = false; };
  }, [sellerListingId, focused, foreground, user?.id, connectionEpoch, state]);
  const suggestions = quickReplies(session, depositsOffered);
  const messages = session?.messages || [];
  const outgoing = optimistic && !messages.some((message) => message.id === optimistic.id) ? optimistic : undefined;
  const items = chatItems(outgoing ? [...messages, outgoing] : messages);
  const replyDisabled = !online || busy || Boolean(pendingThread) || loadingSession || Boolean(threadId && !session);
  const dealerCopy = session?.counterpartyRole === "buyer" || (paused && !session?.counterpartyRole && user?.userType === "dealer");
  const threadUnavailable = Boolean(threadId && !session);
  const showMessages = (id: string) => {
    onOpenMessages(id);
  };

  const send = async (retry?: ChatThread["retryMessage"], reply?: string, replyListingId?: string, opener = false) => {
    const text = retry?.text ?? reply ?? draftText.current.trim();
    const entryTurn = opener || Boolean(autoOpener && text === prefill && !session);
    const retryMedia = retry?.extra?.media_url;
    if (sendLock.current || !online || pendingThread || loadingSession || threadUnavailable || paused || attachment.picking || (!text && !(retry ? retryMedia : attachment.file))) return;

    sendLock.current = true;
    const generation = sendGeneration.current;
    const identity = authService.getIdentityVersion();
    const current = () => sendGeneration.current === generation && identity === authService.getIdentityVersion();
    setBusy(true);
    setError("");
    setActions([]);
    onHistoryChanged();
    let boundThread: string | undefined;
    let turnActions: AssistantAction[] | undefined;
    try {
      let thread = session;
      if (!thread) {
        const entryKey = autoOpener && user?.id ? `assistant:entry:${user.id}:${entryId}` : undefined;
        const retainedThread = entryKey ? await AsyncStorage.getItem(entryKey).catch(() => null) : null;
        if (!current()) return;
        const result = retainedThread ? await assistantService.loadSession(retainedThread) :
          await assistantService.createSession(replyListingId || listingId, entryTurn ? entryId : undefined);
        if (!current()) return;
        if (!result.success || !result.data?.id) {
          setConnectionLost(result.code === "network_unavailable");
          setError(result.error || "Could not start a conversation.");
          return;
        }
        thread = result.data;
        if (entryKey) await AsyncStorage.setItem(entryKey, thread.id);
        if (!current()) return;
        setSession(thread);
        if (visible.current) onThread(thread.id);
        if (autoOpener) boundThread = thread.id;
        // The persisted inbound UUID survives remount and re-authentication.
        // A saved turn is shown with its server pending/retry state.
        const id = thread.id;
        if (entryTurn && (thread.messages?.some((message) => message.id === id) || thread.agentActive === false)) return;
      }

      const files = !reply && !retry && attachment.files.length ? attachment.files : [undefined];
      for (const [index, file] of files.entries()) {
        const turnText = index === 0 ? text : "";
        const uploaded = retryMedia ? { media_url: retryMedia, type: retry?.extra?.type || "image" }
          : file ? await attachment.upload(file, thread.engineState === "seller_collect_documents") : undefined;
        if (!current()) return;
        const mediaUrl = uploaded?.media_url;
        const saved = thread.retryMessage || localRetry;
        const savedTurn = retry || (saved?.text === turnText && saved.extra?.media_url === mediaUrl ? saved : undefined);
        const firstListingId = (thread.messages ?? []).some((message) => senderOf(message) === "self") ? undefined : listingId || thread.listingId || undefined;
        const selectedListingId = savedTurn ? savedTurn.extra?.listing_id : replyListingId ?? firstListingId;
        const previous = pending.current;
        const sameDraft = previous?.thread === thread.id && previous.text === turnText && previous.mediaUrl === mediaUrl && previous.listingId === selectedListingId;
        const messageId = savedTurn?.messageId ?? (entryTurn ? thread.id : sameDraft ? previous.messageId : randomUUID());
        pending.current = { thread: thread.id, text: turnText, mediaUrl, messageId, listingId: selectedListingId };
        const retryKey = user?.id ? sendStorageKey(user.id, thread.id) : undefined;
        const dealId = savedTurn ? savedTurn.extra?.deal_id : thread.activeDealId ?? undefined;
        const retained: Retry = { messageId, text: turnText, extra: { type: uploaded?.type, media_url: mediaUrl, listing_id: selectedListingId, deal_id: dealId } };
        const outgoingMessage: ChatMessage = { id: messageId, type: uploaded?.type || "text", direction: "inbound", sender: "self",
          text: turnText, media_url: mediaUrl, timestamp: new Date().toISOString() };
        setOptimistic(outgoingMessage);
        chatScroll.follow();
        if (retryKey) await AsyncStorage.setItem(retryKey, JSON.stringify(retained)).catch(() => {});
        if (!current()) return;
        const result = await assistantService.sendTurn(thread.id, turnText, messageId, selectedListingId, uploaded, dealId);
        if (!current()) return;
        setConnectionLost(result.code === "network_unavailable");
        if (result.success && result.data?.thread) {
          if (retryKey) void AsyncStorage.removeItem(retryKey).catch(() => {});
          setLocalRetry(undefined);
          chatScroll.follow();
          const next = mergeTurnMessages(result.data.thread, thread.messages || [], outgoingMessage, result.data.replies);
          const { cards, quick_replies, comparison } = result.data;
          const last = next.messages?.at(-1);
          if (last && senderOf(last) === "agent") {
            next.messages = next.messages?.map((message) =>
              message !== last
                ? message
                : {
                    ...message,
                    cards: message.cards ?? cards,
                    quick_replies: message.quick_replies ?? quick_replies,
                    comparison: message.comparison ?? comparison,
                  },
            );
          }
          setSession(next);

          if (visible.current) onThread(next.id);
          const replyActions = result.data.actions;
          turnActions = Array.isArray(replyActions) ? replyActions.filter((action) => action?.type === "connect_dealer" || (action?.type === "reply" && Boolean(action.text?.trim()))) : [];
          setActions(turnActions);
          if ((!reply || boundThread) && (!retry || sameDraft || retry.text === draft.trim())) {
            if (index === 0 && draftText.current.trim() === text) saveDraft("");
            if (file) attachment.consume(file);
            else if (retry && sameDraft && retryMedia && attachment.file) attachment.consume(attachment.file);
          }
          thread = next;
          pending.current = null;
          if (thread.pendingReply || thread.agentActive === false) break;
        } else {
          if (result.code === "booking_deposits_off") setDepositsOffered(false);
          const latest = await assistantService.loadSession(thread.id);
          if (!current()) return;
          if (result.code === "agent_paused" || result.error?.includes("connected directly to the dealer")) {
            setSession(latest.success && latest.data ? latest.data : { ...thread, agentActive: false });
          } else {
            if (latest.success && latest.data) {
              setSession(latest.data);
              const handled = latest.data.messages?.some((message) => message.id === messageId) && !latest.data.pendingReply && !latest.data.retryMessage;
              if (handled) {
                if (retryKey) void AsyncStorage.removeItem(retryKey).catch(() => {});
                setLocalRetry(undefined);
                pending.current = null;
                if (draftText.current.trim() === turnText) saveDraft("");
                if (file) attachment.consume(file);
                break;
              }
            }
            const error = result.error || (result.saved ? "Your message was saved. Retry to get a reply." : "The assistant could not reply. You can retry your message.");
            setLocalRetry({ ...retained, error });
            if (retryKey) await AsyncStorage.setItem(retryKey, JSON.stringify({ ...retained, error })).catch(() => {});
            if (current()) setError(error);
          }
          break;
        }
      }
    } catch (failure) {
      if (current()) setError(failure instanceof Error ? failure.message : "Could not send the attachment.");
    } finally {
      if (current()) {
        setBusy(false);
        setOptimistic(undefined);
        sendLock.current = false;
        onHistoryChanged();
        if (boundThread && visible.current) onPrefillSent(boundThread, turnActions);
      }
    }
  };

  useEffect(() => {
    const opener = prefill?.trim();
    if (!autoOpener || !opener || threadId || !isAuthenticated || !focused || !foreground || !online || !draftReady || openerSent.current) return;
    openerSent.current = true;
    void send(undefined, opener, undefined, true);
    // Each prefilled entry gets one automatic send. Manual retries use the saved turn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpener, prefill, threadId, isAuthenticated, focused, foreground, online, draftReady]);

  const switchMode = async (connect: boolean, action?: AssistantAction) => {
    if (!session || sendLock.current || loadingSession || (dealerCopy && !connect)) return;
    sendLock.current = true;
    const generation = sendGeneration.current;
    const identity = authService.getIdentityVersion();
    const current = () => sendGeneration.current === generation && identity === authService.getIdentityVersion();
    setBusy(true);
    setError("");
    try {
      if (connect) {
        if (session.dealerChat && (!action?.listing_id || action.listing_id === session.listingId)) {
          showMessages(session.dealerChat.threadId);
          return;
        }
        if (action && typeof action.listing_id === "string" && action.listing_id.trim()) {
          const text = typeof action.text === "string" ? action.text.trim() : "";
          const key = JSON.stringify([session.id, action.listing_id, text]);
          const attempt = handoffAttempt.current?.key === key ? handoffAttempt.current : { key, id: randomUUID() };
          handoffAttempt.current = attempt;
          const response = await chatService.connectDealer(action.listing_id, text || undefined, attempt.id,session.id);
          if (!current()) return;
          if (response.success && response.data?.threadId) {
            handoffAttempt.current = undefined;
            setActions([]);
            if (response.data.threadId === session.id) {
              setSession({ ...session, agentActive: false, handoffKey: session.id,
                counterpartyRole: "dealer", counterpartyName: response.data.dealer?.name || session.counterpartyName });
            } else if (visible.current) showMessages(response.data.threadId);
          } else setError(response.error || "Could not connect to the seller.");
          return;
        }
        const response = await assistantService.connectDealer(session.id);
        if (!current()) return;
        if (response.success && response.data?.buyerThreadId) {
          setActions([]);
          const updated = await assistantService.loadSession(session.id);
          if (!current()) return;
          setSession(updated.success && updated.data ? updated.data : { ...session, agentActive: false, handoffKey: session.id });
          if (visible.current && response.data.buyerThreadId !== session.id) showMessages(response.data.buyerThreadId);
        } else setError(response.error || "Could not connect to the seller.");
      } else {
        const response = await assistantService.resumeAgent(session.id);
        if (!current()) return;
        if (response.success && response.data) {
          setSession(response.data);
          onPrefillSent(response.data.id);
        } else setError(response.error || "Could not resume the assistant.");
      }
    } finally { if (current()) { setBusy(false); sendLock.current = false; } }
  };

  if (!isAuthenticated) {
    return <AuthPromptCard title="Hand2Mart Assistant" subtitle="Sign in to ask about vehicles and continue previous conversations." />;
  }

  if (session && (paused || session.counterpartyRole === "buyer")) return (
    <MessagesScreen embedded workspaceThread={session.id} conversationOnly onMissingThread={onMissingThread}
      onReturnToAgent={dealerCopy ? undefined : () => void switchMode(false)}
      returnPending={busy} returnError={error} />
  );

  return (
    <ChatKeyboardView embedded={Boolean(workspace)} style={{ backgroundColor: "#F7F7F2" }}>
      <ScrollView style={{ flex: 1, minHeight: 0 }} ref={chatScroll.ref} onLayout={chatScroll.onViewportLayout} onContentSizeChange={chatScroll.onContentSizeChange} onScroll={chatScroll.onScroll} scrollEventThrottle={16} contentContainerStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", padding: 18, gap: 12 }} keyboardShouldPersistTaps="handled">
        {(!items.length||seller||state==="in_deal")&&<Text accessibilityRole="header" className="text-lg font-bold text-market-primary">
          {state === "in_deal" || session?.engineRole === "mediator" ? "Deal mediator" : seller ? "Sell assistant" : session?.engineRole === "buyer" ? "Buyer assistant" : "Hand2Mart assistant"}
        </Text>}
        {!online || connectionLost ? <Text accessibilityRole="alert" className="rounded-xl bg-amber-50 p-3 text-amber-950">
          {!online ? "You’re offline. Your draft is saved." : "Connection unavailable. Try again when you’re back online."}
        </Text> : null}
        {loadingSession ? <Text accessibilityLiveRegion="polite" className="text-slate-600">Loading conversation…</Text> :
          !items.length && !threadUnavailable && !paused ? (
            <ChatQuickStart disabled={replyDisabled || (autoOpener && !error)} onSend={(text) => void send(undefined, text)} />
          ) : null}
        {items.map(({ message, cards }) => {
          const sender = senderOf(message);
          const agent = sender === "agent";
          return (
            <View key={message.id} className="gap-2">
              {!cards && (message.text || message.media_url) ? (
                <Bubble sender={sender}>
                  {message.text ? agent ? <AssistantReply text={message.text} /> : <Text selectable className={sender === "self" ? "text-white" : "text-slate-900"}>{message.text}</Text> : null}
                  {message.media_url ? <ChatDocument url={message.media_url} type={message.type} label={message.shared_document?.label} /> : null}
                </Bubble>
              ) : null}
              {cards || message.cards?.length ? <ChatListingCards cards={cards ?? message.cards ?? []} disabled={replyDisabled}
                onInterested={(card) => void send(undefined, `I'm interested in the ${card.title}`, card.id)} /> : null}
              {agent&&<AgentNotes message={message} threadId={session?.id} openChat={showMessages}/>}
              {message.dealer_chat ? <Button title={`Open chat with ${message.dealer_chat.name}`} size="sm" variant="wa"
                onPress={() => showMessages(message.dealer_chat!.threadId)} /> : null}
            </View>
          );
        })}
        {!paused && session?.dealerChat ? <Button title={`Open chat with ${session.dealerChat.name}`} variant="wa"
          onPress={() => showMessages(session.dealerChat!.threadId)} /> : null}
        {!paused && actions.filter((action) => (depositsOffered || action.type !== "reply" || !isDepositShortcut(action.label, action.text)) &&
          !(action.type === "connect_dealer" && session?.dealerChat && (!action.listing_id || action.listing_id === session.listingId))).map((action, index) => (
          <Button
            key={`${action.listing_id ?? "thread"}:${index}`}
            title={typeof action.label === "string" && action.label.trim() ? action.label.trim() : action.type === "reply" ? action.text?.trim() || "Reply" : "Connect to seller"}
            variant={action.type==="connect_dealer"?"wa":index===0?"glow":"outline"}
            disabled={busy || loadingSession}
            onPress={() => action.type === "reply" ? void send(undefined, action.text?.trim()) : void switchMode(true, action)}
          />
        ))}
        {pendingThread || (busy && !paused) ? <Typing/> : null}
        {ownedListing && ownedListing.id === sellerListingId ? <View className="gap-2 border-t border-market-line pt-3">
          <Text className="font-semibold text-market-ink">{ownedListing.title} · {({
            draft: "Private draft", pending_approval: "Awaiting approval", rejected: "Correction requested", live: "Live",
          } as Record<string, string>)[ownedListing.listingStatus || ""] || "Status unavailable"}</Text>
          <Button title="Open my listing" size="sm" variant="secondary"
            onPress={() => router.push({ pathname: "/vehicles/[id]", params: { id: ownedListing.id } })} />
        </View> : null}
        {seller && tradeStatus ? <Text className="text-market-muted">Business verification · {tradeStatus.replaceAll("_", " ")}</Text> : null}
        {state === "seller_collect_trade" && !paused ? (
          <Button title="Verify GSTIN / licence" variant="secondary" disabled={replyDisabled} onPress={() => setTradeOpen(true)} />
        ) : null}
        {documentStep ? <Text className="text-market-muted">Attach your RC as a private image or PDF.</Text> : null}
        {tradeOpen && !paused ? <TradeVerificationDialog onClose={() => setTradeOpen(false)}
          onSubmitted={(gst, licence) => {
            const reply = `GSTIN ${gst}, licence ${licence}`;
            void kycService.getDealerMe().then((result) => {
              if (result.success) setTradeStatus(dealerVerificationStatus(result.data));
            });
            if (replyDisabled) { saveDraft(reply); return; }
            return send(undefined, reply);
          }} /> : null}
        {error ? <Text accessibilityRole="alert" className="text-red-800 bg-red-50 p-3 rounded-xl">{error}</Text> : null}
        {!paused && retryTurn ? (
          <Button title="Retry last message" variant="secondary" disabled={replyDisabled} onPress={() => void send(retryTurn)} />
        ) : null}
        {error && autoOpener && !session ? <Button title="Retry opening chat" variant="secondary"
          disabled={!online || busy} onPress={() => void send(undefined, prefill, undefined, true)} /> : null}
        {threadUnavailable && !loadingSession ? <Button title="Retry conversation" variant="secondary" onPress={() => setLoadAttempt((attempt) => attempt + 1)} /> : null}
        {session && !seller && !session.dealerChat && !actions.length && (session.listingId || listingId) ?
          <Button title="Connect to dealer" variant="wa" disabled={replyDisabled} onPress={() => void switchMode(true)} /> : null}
      </ScrollView>
      {chatScroll.awayFromLatest && session?.messages?.length ? (
        <View className="self-end px-4 py-1">
          <Button title="Latest messages" size="sm" variant="secondary" rightIcon="arrow-down" onPress={chatScroll.jumpToLatest} />
        </View>
      ) : null}
      {!dealerCopy && !threadUnavailable ? (
        <View className="w-full max-w-[760px] self-center gap-2 p-2 border-t border-market-line bg-white">
          {!paused && !replyDisabled && suggestions.length ? (
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {suggestions.map(({ label, text }) => <Button key={label} title={label} size="sm" variant="chip" onPress={() => void send(undefined, text)} />)}
            </ScrollView>
          ) : null}
          <View className="flex-row gap-2">
          {!paused ? (
            <ChatAttachmentPicker label={documentStep ? "Attach private RC" : "Attach photo"} fileName={attachment.files.length > 1 ? `${attachment.files.length} attachments` : attachment.file?.name} error={attachment.error} disabled={busy || loadingSession} picking={attachment.picking}
              onPick={() => void attachment.pick({ multiple: false, imagesOnly: !documentStep })} onRemove={attachment.clear} />
          ) : null}
            <TextInput accessibilityLabel="Ask an assistant question" placeholder="Message the Hand2Mart agent" placeholderTextColor="#5E6678" value={draft}
              multiline style={{ maxHeight: 120, minHeight: 46, paddingVertical: 8 }} onChangeText={saveDraft} editable={!busy && !pendingThread && !loadingSession && !paused && !(autoOpener && !error)} maxLength={12000} className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-3xl px-3 text-market-ink" />
            <Button title="Send" loading={busy && !paused} disabled={!online || (!draft.trim() && !attachment.file) || attachment.picking || paused || Boolean(pendingThread) || loadingSession} onPress={() => void send()} />
          </View>
        </View>
      ) : null}
    </ChatKeyboardView>
  );
}
