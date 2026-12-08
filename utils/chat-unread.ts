export type ChatUnread = { threadId: string; unreadCount: number; lastMessageAt?: string; neverOpened?: boolean };

export type UnreadChange =
  | { type: "message"; threadId: string; timestamp: string }
  | { type: "handoff"; threadId: string }
  | { type: "read"; threadId: string; through: number }
  | { type: "forget"; threadId: string };

type Rows = Record<string, ChatUnread>;

export const unreadTimestamp = (value?: string) => value && Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;

export function applyUnreadChange(rows: Rows, change: UnreadChange): Rows {
  const current = rows[change.threadId];
  switch (change.type) {
    case "message": {
      const lastMessageAt = unreadTimestamp(current?.lastMessageAt) > unreadTimestamp(change.timestamp)
        ? current?.lastMessageAt : change.timestamp;
      return {
        ...rows,
        [change.threadId]: {
          threadId: change.threadId, unreadCount: (current?.unreadCount || 0) + 1,
          lastMessageAt, neverOpened: current?.neverOpened,
        },
      };
    }
    case "handoff":
      return current ? rows : { ...rows, [change.threadId]: { threadId: change.threadId, unreadCount: 0, neverOpened: true } };
    case "read":
      if (unreadTimestamp(current?.lastMessageAt) > change.through) {
        return current.neverOpened ? { ...rows, [change.threadId]: { ...current, neverOpened: false } } : rows;
      }
      break;
    case "forget":
      break;
  }
  if (!current) return rows;
  const next = { ...rows };
  delete next[change.threadId];
  return next;
}

export function applyUnreadSnapshot(snapshot: Rows, changes: UnreadChange[]) {
  let rows = snapshot;
  for (const change of changes) {
    // The server may have counted an incoming frame before its snapshot was sent.
    if (change.type === "message" && unreadTimestamp(change.timestamp) <= unreadTimestamp(snapshot[change.threadId]?.lastMessageAt)) continue;
    rows = applyUnreadChange(rows, change);
  }
  return rows;
}
