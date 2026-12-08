export const businessGateCodes = new Set([
  "trade_details_required", "trade_verification_pending", "trade_verification_rejected",
]);

export const digitsOnly = (value: string) => value.replace(/\D/g, "");

export function wholeNumber(value: string, min: number, max: number) {
  const cleaned = value.replace(/[\s,_]/g, "");
  const number = Number(cleaned);
  return /^\d+$/.test(cleaned) && Number.isSafeInteger(number) && number >= min && number <= max ? number : undefined;
}

export function privateDocumentPath(url: string) {
  try {
    const address = new URL(url, "https://hand2mart.invalid");
    if (!["https:", "http:"].includes(address.protocol) || address.username || address.password) return undefined;
    if (/^\/api\/chat\/documents\/[a-f0-9-]+\/[a-f0-9-]+$/i.test(address.pathname)) return address.pathname;
  } catch {}
  return undefined;
}
