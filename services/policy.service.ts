import { acceptedFrom, type PolicyDocument } from "@/lib/policies";
import { WEB_ORIGIN } from "@/constants/links";
import { requestRoute } from "./route-request";

const paths = {
  rc_transfer: "/rc-transfer-terms",
  terms: "/terms",
  privacy: "/privacy",
  dealer_terms: "/dealer-terms",
} as const;
export type PolicyId = keyof typeof paths;
export type Policy = PolicyDocument;
export const policyUrl = (id: PolicyId) => WEB_ORIGIN + paths[id];
export const policyVersions = acceptedFrom;

export function readPolicies(value: unknown): Policy[] {
  const raw = Array.isArray(value) ? value : (value as { documents?: unknown } | null)?.documents;
  return Array.isArray(raw)
    ? raw
        .filter(
          (doc): doc is Policy =>
            doc &&
            Object.hasOwn(paths, doc.id) &&
            typeof doc.title === "string" &&
            Boolean(doc.title) &&
            typeof doc.version === "string" &&
            Boolean(doc.version),
        )
        .map((doc) => ({ ...doc, path: paths[doc.id] }))
    : [];
}

export const fetchPolicies = () => requestRoute<unknown>({ path: "/api/policies" }, false);
export const acceptPolicies = (policies: Policy[], source: "sign_in" | "prompt" | "rc_transfer") =>
  requestRoute({
    path: "/api/policies/accept",
    method: "POST",
    body: { acceptedPolicies: policyVersions(policies), source },
  });
