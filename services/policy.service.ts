import { requestRoute } from "./route-request";

const paths = { terms: "/terms", privacy: "/privacy", dealer_terms: "/dealer-terms" } as const;
export type PolicyId = keyof typeof paths;
export type Policy = { id: PolicyId; title: string; version: string };
export const policyUrl = (id: PolicyId) => `https://hand2mart.com${paths[id]}`;
export const policyVersions = (policies: Policy[]) =>
  Object.fromEntries(policies.map(({ id, version }) => [id, version]));

export function readPolicies(value: unknown): Policy[] {
  const raw = Array.isArray(value) ? value : (value as { documents?: unknown } | null)?.documents;
  return Array.isArray(raw) ? raw.filter((doc): doc is Policy =>
    doc && Object.hasOwn(paths, doc.id) && typeof doc.title === "string" && Boolean(doc.title)
    && typeof doc.version === "string" && Boolean(doc.version)) : [];
}

export const fetchPolicies = () => requestRoute<unknown>({ path: "/api/policies" }, false);
export const acceptPolicies = (policies: Policy[], source: "sign_in" | "prompt") =>
  requestRoute({ path: "/api/policies/accept", method: "POST", body: { acceptedPolicies: policyVersions(policies), source } });
