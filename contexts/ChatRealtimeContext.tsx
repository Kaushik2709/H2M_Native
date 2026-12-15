import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AppState, Platform } from "react-native";
import { API_WS_BASE } from "@/config/api";
import { useAuth } from "@/contexts/AuthContext";
import { authService } from "@/services/auth.service";
import { chatService } from "@/services/chat.service";
import type { ChatMessage } from "@/types";
import { applyUnreadChange, applyUnreadSnapshot, unreadTimestamp as dateValue } from "@/utils/chat-unread";
import type { ChatUnread, UnreadChange } from "@/utils/chat-unread";

export type ChatEvent =
  | { type: "direct_message"; threadId: string; message: ChatMessage }
  | { type: "thread_read"; threadId: string; lastReadAt: string }
  | { type: "dealer_handoff"; threadId: string; title?: string }
  | { type: "dealer_verification"; status: "verified" | "rejected" };

type Listener = (event: ChatEvent) => void;

type ChatRealtime = {
  unread: Record<string, ChatUnread>;
  connectionEpoch: number;
  foreground: boolean;
  online: boolean;
  subscribe: (listener: Listener) => () => void;
  showThread: (id: string) => () => void;
  isThreadVisible: (id: string) => boolean;
  forgetUnread: (id: string) => void;
  reconcileRead: (id: string, lastReadAt?: string) => void;
  refreshUnread: () => Promise<void>;
};

const ChatRealtimeContext = createContext<ChatRealtime | undefined>(undefined);
const emptyUnread: Record<string, ChatUnread> = {};

export function useChatRealtime() {
  const realtime = useContext(ChatRealtimeContext);
  if (!realtime) throw new Error("ChatRealtimeProvider is missing");
  return realtime;
}

const validId = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 128;

function chatEvent(value: unknown): ChatEvent | undefined {
  if (!value || typeof value !== "object") return;
  const event = value as Record<string, unknown>;
  if (event.type === "dealer_verification" && (event.status === "verified" || event.status === "rejected")) {
    return { type: event.type, status: event.status };
  }
  if (!validId(event.threadId)) return;
  if (event.type === "dealer_handoff") return { type: event.type, threadId: event.threadId, title: typeof event.title === "string" ? event.title : undefined };
  if (event.type === "thread_read" && typeof event.lastReadAt === "string" && dateValue(event.lastReadAt)) {
    return { type: event.type, threadId: event.threadId, lastReadAt: event.lastReadAt };
  }
  if (event.type !== "direct_message" || !event.message || typeof event.message !== "object") return;
  const message = event.message as ChatMessage;
  if (validId(message.id) && typeof message.timestamp === "string" && dateValue(message.timestamp) &&
      typeof message.type === "string" && ["self", "agent", "system", "counterparty"].includes(message.sender || "")) {
    return { type: event.type, threadId: event.threadId, message };
  }
}

export function ChatRealtimeProvider({ children }: { children: ReactNode }) {
  const { user,refreshUser } = useAuth();
  const accountId = user?.id;
  const accessToken = useSyncExternalStore(authService.subscribeToAccessToken, () => authService.getToken(), () => null);
  const [foreground, setForeground] = useState(() => !["inactive", "background"].includes(AppState.currentState || ""));
  const [online, setOnline] = useState(() => Platform.OS !== "web" || typeof navigator === "undefined" || navigator.onLine);
  const [connectionEpoch, setConnectionEpoch] = useState(0);
  const [snapshot, setSnapshot] = useState<{ account?: string; rows: Record<string, ChatUnread> }>({ rows: emptyUnread });
  const listeners = useRef(new Set<Listener>());
  const visible = useRef<{ id: string; owner: symbol } | null>(null);
  const unreadRequest = useRef<{ changes: UnreadChange[] } | null>(null);
  const readMarks = useRef(new Map<string, number>());
  const seen = useRef(new Set<string>());
  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => { listeners.current.delete(listener); };
  }, []);

  useEffect(() => {
    const appState = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    if (Platform.OS !== "web" || typeof window === "undefined") return () => appState.remove();
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      appState.remove();
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    setSnapshot({ account: accountId, rows: emptyUnread });
    unreadRequest.current = null;
    readMarks.current.clear();
    seen.current.clear();
  }, [accountId]);

  const showThread = useCallback((id: string) => {
    const owner = Symbol();
    visible.current = { id, owner };
    return () => { if (visible.current?.owner === owner) visible.current = null; };
  }, []);
  const isThreadVisible = useCallback((id: string) => foreground && visible.current?.id === id, [foreground]);

  const update = useCallback((change: UnreadChange) => {
    unreadRequest.current?.changes.push(change);
    setSnapshot((previous) => ({
      account: accountId,
      rows: applyUnreadChange(previous.account === accountId ? previous.rows : emptyUnread, change),
    }));
  }, [accountId]);

  const forgetUnread = useCallback((id: string) => update({ type: "forget", threadId: id }), [update]);

  const reconcileRead = useCallback((id: string, lastReadAt?: string) => {
    const readAt = dateValue(lastReadAt) || Date.now();
    const latestRead = Math.max(readAt, readMarks.current.get(id) || 0);
    readMarks.current.set(id, latestRead);
    update({ type: "read", threadId: id, through: latestRead });
  }, [update]);

  const refreshUnread = useCallback(async () => {
    if (!accountId || authService.getUser()?.id !== accountId) return;
    const identity = authService.getIdentityVersion();
    const request = { changes: [] as UnreadChange[] };
    unreadRequest.current = request;
    const result = await chatService.getUnread();
    if (unreadRequest.current !== request || identity !== authService.getIdentityVersion()) return;
    unreadRequest.current = null;
    if (!result.success || !Array.isArray(result.data)) return;
    const rows = Object.fromEntries(result.data.filter((item) => validId(item.threadId) && (item.unreadCount > 0 || item.neverOpened))
      .map((item) => [item.threadId, item]));
    setSnapshot({ account: accountId, rows: applyUnreadSnapshot(rows, request.changes) });
  }, [accountId]);

  useEffect(() => {
    if (!accountId || !accessToken || !foreground || !online) return;
    const identity = authService.getIdentityVersion();
    let active = true;
    let socket: WebSocket | undefined;
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let connectTimeout: ReturnType<typeof setTimeout> | undefined;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    let backoff = 1000;
    let lastRefreshedToken: string | null = null;
    const currentIdentity = () => active && identity === authService.getIdentityVersion() && authService.getUser()?.id === accountId;
    const schedule = () => {
      if (!currentIdentity()) return;
      clearTimeout(reconnect);
      reconnect = setTimeout(connect, backoff + Math.floor(Math.random() * backoff * 0.25));
      backoff = Math.min(backoff * 2, 30_000);
    };

    const connect = () => {
      const token = authService.getToken();
      if (!token || token !== accessToken || !currentIdentity()) return;
      const address = API_WS_BASE.replace(/\/api\/?$/i, "").replace(/\/$/, "");
      let connection: WebSocket;
      try { connection = new WebSocket(`${address}/ws/chat`, ["h2m-auth." + token, "h2m-chat-v1"]); }
      catch { schedule(); return; }
      socket = connection;
      const current = () => currentIdentity() && socket === connection;
      const monitor = () => {
        clearTimeout(watchdog);
        watchdog = setTimeout(() => { if (current()) connection.close(); }, 60_000);
      };
      connectTimeout = setTimeout(() => { if (current()) connection.close(); }, 10_000);
      connection.onopen = () => {
        if (!current()) return;
        clearTimeout(connectTimeout);
        monitor();
      };
      connection.onmessage = ({ data }) => {
        if (!current()) return;
        try {
          const frame = JSON.parse(String(data));
          if (frame?.type === "direct_chat_ready") {
            backoff = 1000;
            monitor();
            setConnectionEpoch((value) => value + 1);
            void refreshUnread();
            return;
          }
          if (frame?.type === "heartbeat") { monitor(); return; }
          const event = chatEvent(frame);
          if (!event) return;
          monitor();
          if (event.type === "direct_message") {
            if (seen.current.has(event.message.id)) return;
            seen.current.add(event.message.id);
            if (seen.current.size > 500) {
              const oldest = seen.current.values().next().value;
              if (oldest) seen.current.delete(oldest);
            }
            if (event.message.sender === "counterparty" &&
                dateValue(event.message.timestamp) > (readMarks.current.get(event.threadId) || 0)) {
              update({ type: "message", threadId: event.threadId, timestamp: event.message.timestamp });
            }
          } else if (event.type === "thread_read") reconcileRead(event.threadId, event.lastReadAt);
          else if (event.type === "dealer_handoff") {
            update({ type: "handoff", threadId: event.threadId });
          }
          if(event.type==="dealer_verification") void refreshUser();
          listeners.current.forEach((listener) => listener(event));
        } catch {
          // Ignore malformed frames. Canonical reads recover missed messages.
        }
      };
      connection.onclose = ({ code }) => {
        if (!current()) return;
        clearTimeout(connectTimeout);
        clearTimeout(watchdog);
        if (code === 1008 && authService.getToken() === token && lastRefreshedToken !== token) {
          lastRefreshedToken = token;
          // Use the normal 401 path so an expired support session restores
          // its admin and the failed target operation cannot replay as admin.
          void authService.makeAuthenticatedRequest("/api/auth/profile").catch(() => {}).finally(schedule);
        } else schedule();
      };
    };
    connect();
    void refreshUnread();
    return () => {
      active = false;
      clearTimeout(reconnect);
      clearTimeout(connectTimeout);
      clearTimeout(watchdog);
      socket?.close();
    };
  }, [accessToken, accountId, foreground, online, reconcileRead, refreshUnread, refreshUser, update]);

  return <ChatRealtimeContext.Provider value={{
    unread: snapshot.account === accountId ? snapshot.rows : emptyUnread, connectionEpoch, foreground, online,
    subscribe, showThread, isThreadVisible, forgetUnread, reconcileRead, refreshUnread,
  }}>{children}</ChatRealtimeContext.Provider>;
}
