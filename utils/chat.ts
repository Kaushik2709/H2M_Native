import type { ChatDocumentKind, ChatListingCard, ChatMessage, ChatThread } from "@/types";

export const senderOf = (message: ChatMessage) => message.sender || (message.direction === "inbound" ? "self" : "agent");
export const isDirectChat = (thread: ChatThread) => Boolean(thread.handoffKey || thread.counterpartyRole);

export function chatItems(messages: ChatMessage[]) {
  const items: { message: ChatMessage; cards?: ChatListingCard[] }[] = [];
  for (const message of messages) {
    const card = message.cards?.[0];
    const isCar = senderOf(message) === "agent" && message.cards?.length === 1 && card &&
      /^\s*\d{1,2}[.)]\s+/.test(message.text ?? "") && message.text?.includes(`/vehicles/${card.id}`);
    if (isCar) {
      const previous = items.at(-1);
      if (previous?.cards) {
        previous.cards.push(card);
        previous.message = message;
      } else items.push({ message, cards: [card] });
    } else items.push({ message });
  }
  return items;
}

const steps: Record<string, [string, string][]> = {
  seller_confirm_specs: [["Looks right", "yes"], ["Correct a detail", "no"]],
  seller_collect_photos: [["Finish photos", "done"]],
  seller_collect_condition: [["Skip for now", "skip"], ["Add condition", "first owner, no accident"]],
  seller_confirm_publish: [["Save private draft", "publish"]],
  seller_awaiting_submit: [["Submit for review", "submit"]],
  buyer_view_listing: [["I’m interested", "yes"], ["See more cars", "Show more cars like this one."]],
  in_deal: [["Place order", "place order"], ["Book a test drive", "book test drive"]],
};

export const looksLikeSeller = (text: string) => /\b(?:sell|selling|list my|list a vehicle|my listing)\b/i.test(text);

export function isSellerThread(thread: ChatThread | null, opener = "") {
  return Boolean(thread?.engineState?.startsWith("seller_") || thread?.engineRole === "seller" ||
    thread?.intentClass === "sell" || looksLikeSeller(opener) ||
    thread?.messages?.filter((message) => senderOf(message) === "self").slice(-6).some((message) => looksLikeSeller(message.text || "")));
}

export const isDepositShortcut = (label?: string, text?: string) =>
  text?.trim().toLowerCase() === "book" || /(?:₹|rs\.?\s*)\s*1,?000\b/i.test(label || "");

export function quickReplies(thread: ChatThread | null, depositsOffered: boolean) {
  const last = thread?.messages?.at(-1);
  const fallback = [...(steps[thread?.engineState ?? ""] ?? [])];
  if (isSellerThread(thread) && !thread?.engineState?.startsWith("seller_")) fallback.push(
    ["Continue my listing", "Continue my listing using what I already shared. Ask for the next missing detail."],
    ["Photo checklist", "Which photos should I upload for my listing?"],
  );
  if (thread?.engineState === "in_deal" && depositsOffered) fallback.unshift(["Book ₹1,000", "book"]);
  if (thread?.engineState === "buyer_browse") {
    const lastUser = thread.messages?.findLastIndex((message) => senderOf(message) === "self") ?? -1;
    const replies = thread.messages?.slice(lastUser + 1) ?? [];
    const count = new Set(replies.flatMap((message) => message.cards?.map((card) => card.id) ?? [])).size ||
      replies.reduce((sum, message) => sum + (message.text?.match(/(?:^|\n)\s*\d+[.)]\s+[^\n]+/g)?.length ?? 0), 0);
    if (count > 1) fallback.push([`Compare ${count} offers`, "Compare the current offers by price, mileage, year, dealer and city."]);
    fallback.push(["Change my search", "Help me refine this search. Ask which requirement I want to change."]);
  }

  const seen = new Set<string>();
  return [...(last && senderOf(last) === "agent" && Array.isArray(last.quick_replies) ? last.quick_replies : []), ...fallback.map(([label, text]) => ({ label, text }))]
    .filter((chip) => {
      if (typeof chip?.label !== "string" || typeof chip.text !== "string" || !chip.label.trim() || !chip.text.trim()) return false;
      if (!depositsOffered && isDepositShortcut(chip.label, chip.text)) return false;
      if (thread?.dealerChat && /\bconnect\b.*\b(?:dealer|seller)\b/i.test(`${chip.label} ${chip.text}`)) return false;
      const label = chip.label.trim().toLowerCase();
      if (seen.has(label)) return false;
      seen.add(label);
      return true;
    }).slice(0, 6);
}

export const documentLabels: Record<ChatDocumentKind, string> = {
  rc: "RC", insurance: "Insurance", puc: "PUC certificate", fitness: "Fitness certificate",
  service: "Service record", loan: "Loan closure / NOC", invoice: "Purchase invoice", papers: "Papers",
};

export function pendingDocuments(messages: ChatMessage[]) {
  const pending = new Map<ChatDocumentKind, string>();
  for (const message of messages) {
    if (senderOf(message) === "counterparty" && Array.isArray(message.document_requests)) {
      for (const kind of message.document_requests) {
        if (Object.hasOwn(documentLabels, kind)) pending.set(kind, message.id);
      }
    }
    if (senderOf(message) === "self" && message.shared_document) {
      pending.delete(message.shared_document.kind as ChatDocumentKind);
      pending.delete("papers");
    }
  }
  return [...pending.entries()];
}

export function flagWarning(flags?: string[]) {
  if (flags?.includes("off_app_payment") || flags?.includes("payment_id")) {
    return "Keep payments in Hand2Mart. Never send a deposit directly to a dealer.";
  }
  if (flags?.includes("phone_number")) return "A phone number was shared. Keep bookings and payments in Hand2Mart.";
}


export function mergeChatMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  return [...new Map([...current, ...incoming].map((message) => [message.id, message])).values()]
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
}
