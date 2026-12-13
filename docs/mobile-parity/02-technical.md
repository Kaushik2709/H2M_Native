# 02 · Technical document: mobile parity with the web app and API

This document covers:
- how the web app is built,
- what the API already expects from clients,
- where the mobile app falls short,
- the change set that closes each gap.

Design references (**D1…D12**) point to [01-design.md](01-design.md).

Code audited on 13 Dec 2026, at the branch each repository deploys from:

| Repo | Branch | Commit | Deploys to |
|---|---|---|---|
| `Hand2Mart/h2m-native` (this repo) | `main` (default) | `2b5871a` | EAS builds (`eas.json`: development, preview, production, apk) |
| `Hand2MartIndia/hand2mart-wheels-hub` (web) | `main` = `prod1` | `7f31989` | app.hand2mart.com (`main`), hand2mart.me (`prod1`); published by hand with `scripts/deploy.sh` |
| `Hand2MartIndia/H2M-MVP-1-backend` (API) | `main` = `prod1` | `5bb862e` | api.hand2mart.com; GitHub Actions deploy on push to `main` |
| `Hand2Mart/h2m-agentic-engine` (AI layer) | `main` = `prod1` | `934d190` | GitHub Actions deploy on push to `main` |

All three server-side repos enforce the release path `prod1` → `main` (`.github/scripts/on-prod1.sh`). The web staging site, hand2mart.me, calls the production API.

---

## 1. System at a glance

```mermaid
flowchart LR
  subgraph Clients
    W["Web app (React + Vite)"]
    M["Mobile app (Expo / React Native)"]
  end
  subgraph API["Node API · api.hand2mart.com"]
    R["REST /api/*"]
    WS["WebSocket /ws/chat, /ws/auction"]
  end
  E["Agentic engine (Go)"]
  DB[("Postgres + pgvector")]
  S3[("R2 storage: photos, private documents")]
  WA["WhatsApp Cloud API"]

  W -- "Bearer JWT" --> R
  M -- "Bearer JWT" --> R
  W -. "h2m-auth.JWT subprotocol" .-> WS
  M -. "h2m-auth.JWT subprotocol" .-> WS
  R -- "internal key + user JWT: POST /chat/turn" --> E
  E -- "internal key: /api/internal/*" --> R
  R --- DB
  R --- S3
  WA --> E
```

**Clients never call the engine directly.** Every agent turn goes `POST /api/chat/turn` → Node → engine `POST /chat/turn`, with the user's JWT forwarded. The engine reads `userId` and `userType` from it. The mobile app already does this correctly (`services/assistant.service.ts`), so no mobile change touches the engine.

Some agent notes are added **by Node**, not by the engine (`chat-history.service.ts`):
- the paid history offer (`car_history_offer`);
- the dealer document request (`document_request`).

---

## 2. Web app structure (the reference implementation)

### 2.1 Stack

- React 18.3, Vite 5, TypeScript.
- `react-router-dom` 6.
- Redux Toolkit 2 (`src/store`) for auth, chat, bookings, notifications, dealer profile and platform config. TanStack Query is used in places.
- Tailwind with shadcn/Radix and lucide icons. No animation library: motion is CSS keyframes plus `components/Reveal.tsx`.
- An axios client (`src/services/api.ts`, exported as `apiService`) with refresh-on-401 (`services/authRefresh.ts` → `POST /api/auth/refresh`).
- API base: `https://api.hand2mart.com/api` in production, `VITE_API_BASE_URL` in development (`src/config/api.ts`).

### 2.2 Folder layout (`src/`)

| Folder | Holds | Notes for mobile |
|---|---|---|
| `pages/` | Route screens (`Index`, `VehicleDetail` 2.4k lines, `Chat` 1.8k lines, `DealerDashboardPage`, `AdminDashboard`, `Contact`, `RcTransferTerms`, `SellLanding`, …) | Screen-level reference for layout and states |
| `components/` | Feature components (`CarHistoryModal`, `RcTransferTermsDialog`, `RcTransferProgress`, `PolicyGate`, `InspectionModal`, `SiteIntro`, `BrandMark`), `chat/` (cards and assistant), `sell/`, `admin/`, `ui/` (shadcn) | Port the behaviour; restyle natively |
| `lib/` | **Pure TypeScript rules** with vitest tests (39 test files): `closed-launch`, `policies`, `rc-transfer`, `rc-transfer-terms`, `car-history`, `buyer-actions`, `vehicle-checks`, `dealer-assistant`, `agent-documents`, `support`, `inspections`, `purchase-requests`, `chat-links`, `chat-mode` | **Copy into mobile `lib/` unchanged** (§6.1). Only `policies.ts` (`sessionStorage` default argument) and `chat-links.ts` (guarded `window`) touch browser globals. |
| `store/` | Redux slices + `chatSocket.ts` (WebSocket manager) + `listeners.ts` | The mobile app uses React context; keep it |
| `services/` | `api.ts`, `authRefresh.ts` | Mobile equivalents live in `services/*.service.ts` |
| `types/` | `api.ts`, `chat.ts`: the message and thread shapes | Merge the missing fields into mobile `types/index.ts` (§6.2) |

### 2.3 Routes and role gates (condensed)

| Path | Screen | Gate |
|---|---|---|
| `/` | `Index` + `SiteIntro` (once per session) | public |
| `/vehicles`, `/vehicles/:id` | catalogue, car detail | public |
| `/chat` | agent and direct chat (`?thread=`, `?listing=`, `?text=`, `?inbox=1`) | signed in |
| `/sell` | `SellLanding`: the sell flow if `canSell` (dealer/admin), else `ClosedLaunchSell` | public |
| `/profile?tab=requests` | buyer purchase requests + RC transfer progress | signed in |
| `/dealer?tab=inventory\|purchase-requests\|inbound\|bookings\|inspections\|analytics\|reviews\|referrals` | dealer workspace | dealer, admin |
| `/admin?tab=…` | listings, dealers, KYC, inspections, purchases & RC, flagged, support inbox, vehicle history, users, demand, analytics | admin |
| `/auth`, `/auth/dealer`, `/dealer/register`, `/auth/callback` | sign-in (Google + consent checkbox), dealer login and sign-up (consent for 3 policies) | public |
| `/contact`, `/terms`, `/privacy`, `/dealer-terms`, `/rc-transfer-terms`, `/help`, `/faq` | footer pages | public |

Mounted globally in `App.tsx`:
- `<PolicyGate/>`: blocking whenever `user.pendingPolicies` is non-empty.
- `<ChatNotifications/>`: live toasts.
- `ImpersonationBanner` (in `Layout`).

### 2.4 Feature modules: web files and the endpoints they use

| Feature | Web files | Endpoints |
|---|---|---|
| Policies / consent | `lib/policies.ts`, `components/PolicyGate.tsx`, `pages/Auth.tsx`, `pages/AuthCallback.tsx`, `pages/DealerRegister.tsx` | `GET /api/policies`, `POST /api/policies/accept`, `GET /api/auth/profile` (`pendingPolicies`), `POST /api/auth/dealer/register` (`acceptedPolicies`) |
| Closed launch | `lib/closed-launch.ts`, `components/sell/ClosedLaunchSell.tsx`, `lib/chat-links.ts` | `GET`/`POST /api/waitlist/me`; `403 dealer_only` from `POST /api/vehicles`, `POST /api/vehicles/:id/submit` |
| RC on the car page | `RegistrationCard` in `pages/VehicleDetail.tsx`, `lib/vehicle-checks.ts` | `GET /api/vehicles/:id` → `registration` (+ `recordsCheck`) |
| RC transfer | `lib/rc-transfer.ts`, `lib/rc-transfer-terms.ts`, `components/RcTransferTermsDialog.tsx`, `components/RcTransferProgress.tsx`, `components/profile/RequestsTab.tsx` | `POST /api/purchase-requests` (`rcTransfer`), `GET /api/purchase-requests/vehicle/:id`, `POST /api/purchase-requests/:id/rc-transfer`, `POST /api/policies/accept` (`rc_transfer`) |
| Vehicle history (paid, on demand) | `lib/car-history.ts`, `components/CarHistoryModal.tsx`, `components/chat/CarHistoryOfferCard.tsx` | `POST /api/vehicles/:id/history-requests` |
| PDI inspections | `lib/inspections.ts`, `components/InspectionModal.tsx`, `components/DealerInspections.tsx` | `GET /api/inspections/options`, `POST /api/inspections`, `GET /api/inspections/mine`, `POST /api/inspections/:id/cancel`, `GET /api/inspections/dealer` |
| Agent chat | `pages/Chat.tsx`, `components/chat/{ListingCards,SuggestionTray,QuickStart,ReplyFeedback,AgentDocumentRequestCard,CarHistoryOfferCard}.tsx`, `lib/chat-cards.ts`, `lib/chat-mode.ts`, `lib/agent-documents.ts` | `POST /api/chat/turn`, `GET /api/chat/session`, `POST /api/chat/sessions`, `POST /api/chat/connect-dealer`, `POST /api/chat/request-documents`, `POST /api/chat/messages/:id/feedback` |
| Dealer facilitation (direct chat) | `components/chat/DealerAssistantCard.tsx`, `lib/dealer-assistant.ts`, `components/DocumentLink.tsx` | `POST /api/chat/sessions/:id/share-document`, `POST /api/chat/sessions/:id/direct-messages` (`document_kind`), `POST /api/chat/photo` (`kind=document`), `GET /api/chat/documents/:owner/:id`, `POST /api/chat/sessions/:id/ask-agent` |
| Support | `lib/support.ts`, `pages/Contact.tsx` | `POST /api/support/inquiries` |
| Live chat socket | `store/chatSocket.ts` | `wss://api.hand2mart.com/ws/chat`, subprotocols `h2m-chat-v1` + `h2m-auth.<JWT>`. Frames: `direct_message`, `dealer_handoff`, `thread_read`, `dealer_verification`, `heartbeat` (25 s); reconnect after 60 s of silence |

---

## 3. Mobile app structure today

| Part | What there is |
|---|---|
| Runtime | Expo SDK 58 (`expo ~58.1.0`), React Native 0.88, React 19.3, React Compiler and typed routes on |
| Navigation | `expo-router` with a drawer (`app/(drawer)/_layout.tsx`, 15 links) around tabs (`app/(drawer)/(tabs)/_layout.tsx`: Home, Auctions, Sell, Bookings, Profile, plus hidden secondary tabs). The car detail is `app/components/VechicleDetails.tsx` (`?id=`). |
| Styling | NativeWind 4 + `Market` tokens (`constants/marketplace.ts`, `tailwind.config.js`); legacy `constants/theme.ts` |
| Motion | Reanimated 4 primitives in `components/motion/MotionPrimitives.tsx` (`ScalePressable`, `FadeInSlide`, `PulseBeacon`, `AnimatedProgressBar`, `ShimmerBlock`, `AnimatedSegmentedControl`) |
| API access | `config/api.ts` (`EXPO_PUBLIC_API_BASE` / `EXPO_PUBLIC_NATIVE_API_BASE`, default `https://api.hand2mart.com`). `services/route-request.ts` (`requestRoute`, returns `{success, data, error, code}`). `services/auth.service.ts` (`makeAuthenticatedRequest`; access and refresh tokens in AsyncStorage, only the Google PKCE verifier in SecureStore). |
| Auth | Google via PKCE in the in-app browser (`/api/auth/google?code_challenge=…&redirect_uri=h2mnative://auth/callback` → `POST /api/auth/google/exchange`); dealer email + password login and sign-up (`components/AuthPromptCard.tsx`); admin support sessions |
| Chat | Assistant (`Assistant.tsx`): agent turns, polling `pendingReply`, connect/resume. Messages (`Messages.tsx`): direct chat + `/ws/chat`, photo/PDF attachments (`ChatAttachmentPicker`). `components/chat/ChatDocument.tsx` already opens private `/api/chat/documents/…` files with the bearer token. |
| Commerce | Bookings hub (`Bookings.tsx`: bookings, test drives, offers = purchase requests, wallet), deposits gated by `GET /api/payments/config` (`VechicleDetails.tsx:143–150`), dealer KYC, trade verification, referrals, admin tools |

**Already at parity:** catalogue and search, wishlist, notifications (polled), test drives, purchase requests (without RC), deposits gate, dealer referrals, dealer KYC and trade verification, admin review and support session, private document viewing, native Google sign-in.

---

## 4. API guidelines the app must follow

These are contracts the API already has. The web app follows them; the mobile app does not yet. Responses use the shape `{ success, data?, error?, code? }`.

### 4.1 Policies

- `GET /api/policies` → `data.documents[] = {id, title, path, version}`. Ids are `terms`, `privacy`, `dealer_terms` (all `2026-12-06`) and `rc_transfer` (`2026-12-09`). Verified locally.
- `GET /api/auth/profile` → the user includes `pendingPolicies[]`:
  - buyers: `terms` + `privacy`;
  - dealers: `terms` + `privacy` + `dealer_terms`;
  - admins: none;
  - `rc_transfer` is never listed as pending.
- `POST /api/policies/accept {acceptedPolicies: {<id>: "<version>"}, source: "sign_in"|"prompt"|"rc_transfer"}` → `{pending}`. Errors:
  - `400 invalid_policies`
  - `409 policy_version_changed` (`stale[]`): re-read the versions and ask again
  - `403 impersonation_forbidden`: support session
- `POST /api/auth/dealer/register` **must** carry `acceptedPolicies` for `terms`, `privacy` and `dealer_terms`. Without them the API answers `400 invalid_policies`. Verified locally: see §7.1.
- **The API does not block other calls while policies are pending.** The gate exists only in the client, so a client without one never collects consent.

### 4.2 Closed launch

- `POST /api/vehicles` and `POST /api/vehicles/:id/submit` from any account that is not a dealer or admin → `403 {code: "dealer_only", error: "Selling on Hand2Mart is open to partner dealers during our closed launch. …"}`. Verified locally.
- `GET /api/waitlist/me` → `{onList, email}`.
- `POST /api/waitlist/me` → `{onList: true, email}`. Errors: `400 no_email`, `403 impersonation_forbidden`.
- The agent tells blocked users the same thing and links `<web>/sell`. The app must map that link to its own Sell tab (§4.8).

### 4.3 RC transfer

- **Opt-in:**
  - `POST /api/purchase-requests {vehicleId, offeredPrice, message?, rcTransfer: true}`;
  - or, after a "place order" booking: `GET /api/purchase-requests/vehicle/:id` then `POST /api/purchase-requests/:id/rc-transfer`.
- Without a current `rc_transfer` acceptance the API answers `409 rc_transfer_terms_required`. Show the terms (D6), `POST /api/policies/accept {acceptedPolicies: {rc_transfer: <version>}, source: "rc_transfer"}`, and retry once.
- Other errors: `409 invalid_status`, `403` (not the buyer).
- `purchaseRequest.rcTransfer`: `null` or
  ```
  {id, status: open|on_hold|completed|cancelled,
   steps[]: {key, label, detail, state: pending|done|skipped, at},
   stepsDone, stepsTotal, currentStep, rtoApplicationNumber, createdAt, updatedAt, completedAt}
  ```
  There are 10 steps (API `src/services/rc-transfers.ts`).

### 4.4 Registration and record checks (car page)

`GET /api/vehicles/:id` → `registration`. A local response for a verified listing:

```json
{"rcStatus":"verified","rcOnFile":true,"registrationNumberMasked":"WB 02 •• ••65","registrationState":"West Bengal",
 "rtoCode":"WB-02","registrationYear":null,"numberOfOwners":1,"insuranceType":null,"insuranceValidUntil":null,
 "insuranceActive":null,"accidentHistory":false,"floodDamage":false,"serviceHistoryAvailable":false,"recordsCheck":null}
```

`recordsCheck`, when staff or a provider have run a check, is:

```
{checkedAt, source, ownerCount, rcStatus, hypothecation, blacklisted,
 pendingChallans, insuranceValidUntil, pucValidUntil, fitnessValidUntil}
```

The raw provider response is never exposed.

### 4.5 Vehicle history on demand

- `POST /api/vehicles/:id/history-requests {action: "view"|"pay", items?, source?: "car_page"|"chat"}`.
  - `items` ⊂ `rc_history, service_record, insurance_claims, challans_loan`.
  - Returns `{status: viewed|pay_clicked|paid, items, payments: "not_open"}`.
- Send `view` when the sheet opens and `pay` on "Continue to payment". Nothing is charged yet.
- Errors: `400 invalid_field` (`field`), `403 impersonation_forbidden`, `404`, `409 own_listing`.
- In chat: an agent message with `car_history_offer: {listing_id, listing_name}` gets the offer card (D9).

### 4.6 Documents in chat (dealer facilitation)

**Message fields** (`SerializedMessage`):

| Field | Shape | Meaning |
|---|---|---|
| `document_requests` | `kind[]` | Kinds the buyer asked for in a direct message. Kinds: `rc, insurance, puc, fitness, service, loan, invoice, papers`. |
| `shared_document` | `{id?, kind, label}` | A document the dealer shared. `kind` may also be `supporting`. |
| `document_request` | `{kinds, labels, state: sent\|pending\|offered, listing_id, dealer_name, direct_thread_id?}` | Set on an agent message in the buyer's agent chat |

**Thread field:** `listingDocuments[] = {id: "rc"|"supporting-<n>", kind: "rc"|"supporting", label, url}`. It appears only on the listing owner's copy of a direct chat.

**Endpoints:**

| Call | Body | Result | Errors |
|---|---|---|---|
| `POST /api/chat/sessions/:id/share-document` | `{documentId, kind?, message_id?}` | `201` message | `403 not_listing_owner`, `404 document_not_found` |
| `POST /api/chat/sessions/:id/direct-messages` | `{text, type, media_url, message_id, document_kind}` | `201` message | (upload first via `POST /api/chat/photo` with `kind=document`) |
| `POST /api/chat/request-documents` | `{listing_id, kinds, agent_thread_id?}` | `201 {threadId, sent, pending}` | `400 invalid_kinds`, `409 own_listing` |
| `POST /api/chat/sessions/:id/ask-agent` | none | — | `409 dealer_copy_direct_only` on the dealer's copy |

**When the dealer card shows:** `pendingDocumentRequests()` (web `lib/dealer-assistant.ts`) merges the API tags with keywords found in the buyer's text. `documentsMentioned` matches English, Hinglish, Hindi and Bengali. A request counts as answered once a later `shared_document` of the same kind arrives.

### 4.7 Agent turn payload

`POST /api/chat/turn {text, type, media_url, session_id, message_id, listing_id, deal_id}` returns:

```
{replies, session, thread, actions?, cards?, quick_replies?, comparison?}
```

- On a `503`, retry with the same `message_id`.
- Messages in `thread.messages[]` also carry `cards[]`, `quick_replies[]`, `feedback`, `dealer_chat`, `flags[]` (`off_app_payment | payment_id | phone_number`), `document_request` and `car_history_offer`.

Engine payload types:

| Field | Shape |
|---|---|
| `actions[]` | `{type: "connect_dealer"\|"reply", listing_id, label, text?}` |
| `cards[]` | `{id, title, price, year, kilometersDriven, city, fuelType, transmission, image, dealershipName, match: exact\|partial, note, own}` |
| `quick_replies[]` | up to 6 `{label, text}` |
| `comparison` | `{title, offers[], rows[{label, values}], opinion, grounded_in}` |

Feedback: `POST /api/chat/messages/:id/feedback {value: "up"|"down"|null}`.

### 4.8 Links inside agent replies

Replies embed **web URLs**: `https://app.hand2mart.com/vehicles/<id>`, `/vehicles/<id>?inspect=1`, `/sell`, `/chat?...`. The app must route these internally:

| Link | Route in the app |
|---|---|
| `/vehicles/:id` | `/components/VechicleDetails?id=:id` |
| `/vehicles/:id?inspect=1` | the same, plus open D7 |
| `/sell` | the Sell tab, which shows D3 for non-dealers |
| anything else | the browser |

Hosts to treat as "ours": `app.hand2mart.com`, `hand2mart.me`, `hand2mart.com`, and `localhost` in development.

### 4.9 Inspections and support

**Inspections:**
- `GET /api/inspections/options?vehicleId` → `{providers[{id, name, areas, price, terms, slots[{date, times[]}]}], payment: {mode: "pay_inspector"}}`, over 7 days.
- `POST /api/inspections {vehicleId, providerId, date, time, acceptTerms: true, notes?}`. Errors:
  - `400 terms_required`
  - `409 vehicle_unavailable`
  - `409 inspection_unavailable`
  - `409 inspection_exists` (`inspectionId`)
  - `409 slot_taken`
- `GET /api/inspections/mine?vehicleId`
- `POST /api/inspections/:id/cancel` (`409 invalid_transition` once it is no longer open)
- Dealers: `GET /api/inspections/dealer`

**Support:**
- `POST /api/support/inquiries {name, email, phone?, topic, message, source_page?, website: ""}` (`website` is a honeypot; always send it empty) → `201 {reference: "H2M-XXXXXX", createdAt}`.
- Errors: `400 invalid_field` (`field`), `403 impersonation_forbidden`, `429 rate_limited` (5 per 15 min).

---

## 5. Gap register

Priority:
- **P0**: broken today, or consent/compliance.
- **P1**: the parity the business asked for (RC, history, agentic facilitation).
- **P2**: polish and brand.

Size: **S** ≤ 1 day, **M** 2–3 days, **L** 4–5 days for one developer.

| ID | Gap | Evidence | P | Size | Design |
|---|---|---|---|---|---|
| **G1** | Dealer sign-up from the app fails: `dealerRegister` sends no `acceptedPolicies` | `services/auth.service.ts:270–288`; local API answers `400 invalid_policies` (§7.1) | P0 | S | D5 |
| **G2** | No policy gate and no sign-in consent. App users never accept Terms, Privacy or Dealer Terms, and the API doesn't enforce it (§4.1). | No `pendingPolicies` / `policies` use anywhere in the app; `AuthPromptCard.tsx` has no consent checkbox | P0 | M | D5 |
| **G3** | Closed launch missing: Sell is open to every signed-in user, and a buyer's submit ends in `403 dealer_only` with a generic error. No waitlist. | `Sell.tsx:324` checks only `isAuthenticated`; local `POST /api/vehicles` as buyer → `403 dealer_only` (§7.1) | P0 | S | D3 |
| **G4** | RC detail parity on the car page: no RC pending/mismatch states from `rcStatus`, no State & RTO, no service-history row, no `recordsCheck` rows | `VechicleDetails.tsx:551–588` | P1 | S | D4 |
| **G5** | RC transfer: no opt-in, no consent sheet, no `409 rc_transfer_terms_required` handling, no progress for buyer or dealer | No `rcTransfer` in `services/purchase-request.service.ts`, `Bookings.tsx` | P1 | M | D6 |
| **G6** | Vehicle history on demand: no "View vehicle history" row, no sheet, no `history-requests` call, no chat offer card | No `history-requests` anywhere in the app | P1 | M | D4, D4a, D9 |
| **G7** | Agentic facilitation for dealers: the dealer never sees the Hand2Mart assistant card, cannot share the RC on file or upload a requested document with `document_kind`, and shared documents render as bare files | `Messages.tsx:205–209` renders only `text` + `media_url`; `types/index.ts:431–439` lacks `document_requests`, `shared_document`; `ChatThread` lacks `listingDocuments` | P1 | M | D8 |
| **G8** | Agent chat parity: only `connect_dealer` actions are drawn (`Assistant.tsx:154`); `reply` actions, `cards`, `quick_replies`, `comparison`, `document_request`, `car_history_offer`, `flags` and feedback are dropped; web links aren't routed; no "Ask the agent" from a direct chat | `Assistant.tsx`, `Messages.tsx`, `types/index.ts` | P1 | L | D9 |
| **G9** | PDI inspections: nothing in the app (the engine already sends `?inspect=1` links) | No `/api/inspections` calls | P1 | M | D7 |
| **G10** | Brand and accent: three palettes, Expo template icon/splash, no opening animation, no `glow`/`wa`/`soft` CTA variants, off-brand `blue-*` in 12 files (`Assistant`, `Auction`, `Bookings`, `Messages`, `Sell`, `auction/[id]`, `Auctionroom`, `VechicleDetails`, `live-auction`, `MotionPrimitives`, `ConfirmDialog`, `Hand2MartWordmark`) | §1 of 01-design | P2 | L | D1, D2, D12 |
| **G11** | Support is a `mailto:` link; Help links to staging Terms/Privacy | `Help.tsx:31–33` | P2 | S | D10, D11 |
| **G12** | Chat socket robustness: no `dealer_verification` frame handling and no reconnect after 60 s of silence | `Messages.tsx:115–125`, `components/chat/ChatAlerts.tsx:23` vs web `store/chatSocket.ts` | P2 | S | none |
| **G13** | Access and refresh tokens live in AsyncStorage (unencrypted on Android) | `services/auth.service.ts:77–79`, `services/api.client.ts` | P2 | S | none |

**Backend gaps found, not changed here** (each would be its own API PR):

| Gap | Effect on mobile |
|---|---|
| No push-token endpoint or table | Notifications stay polled (`/api/notifications/unread-count`) |
| `/api/auth/refresh` returns only `{token}` (no rotation) and sign-out is stateless | Session security |
| No app-version or platform header | Old builds can't be told to update |
| No server-side policy enforcement | See G2 |
| `/ws/auction` is unauthenticated and `GET /api/dealers/:id/analytics` is public | Data exposure |

---

## 6. Change set

### 6.1 Shared rules: copy, don't rewrite

Copy these web modules into a new mobile `lib/` folder, keeping the file names. They are pure TypeScript with no React or DOM imports. Copy the matching `*.test.ts` files too.

| Module | Used for |
|---|---|
| `closed-launch.ts` | `canSell`, labels, `WAITLIST_CTA`, `waitlistJoinedText` |
| `policies.ts` | Policy ids, `pickPolicies`, `acceptedFrom`. Drop the `sessionStorage` helpers: on mobile, keep the sign-in agreement in memory in `authService` across the in-app browser hop. |
| `rc-transfer.ts`, `rc-transfer-terms.ts` | `canAskForRcTransfer`, `showRcTransfer`, `rcCheckboxAction`, `RC_TERMS_SUMMARY` |
| `car-history.ts`, `buyer-actions.ts` | `historyCtaFor`, `carHistoryOfferOf`, `historySavedText`, `HISTORY_ITEMS` |
| `vehicle-checks.ts` | `recordsRows` |
| `dealer-assistant.ts`, `agent-documents.ts` | `documentsMentioned`, `pendingDocumentRequests`, document request text |
| `inspections.ts`, `support.ts`, `purchase-requests.ts` | Status labels, validation, error text |
| `chat-links.ts` (+ `flagWarning` from `chat-mode.ts`) | Link rewriting, flag notes |

The modules import `@/types/chat` and `@/types/api`: point those imports at the mobile `types/index.ts` once §6.2 lands. This keeps the web and the app answering the same way, for example which Hinglish phrase counts as an RC request. When either side changes a rule, diff the two folders.

### 6.2 Types (`types/index.ts`)

- **`ChatMessage`** += `cards?`, `quick_replies?`, `feedback?`, `dealer_chat?`, `flags?`, `document_requests?`, `shared_document?`, `document_request?`, `car_history_offer?`.
- **`ChatThread`** += `listingDocuments?`, `dealerChat?`, `counterpartyRole: "dealer"|"buyer"|null`.
- **`User`** += `pendingPolicies?: PolicyDocument[]`, `impersonatedBy?`.
- **Vehicle registration** += `rcStatus`, `rtoCode`, `registrationYear`, `insuranceValidUntil`, `recordsCheck`.
- **`PurchaseRequest`** += `rcTransfer`.
- **`AssistantAction`** (`services/assistant.service.ts`) widens to `{type: "connect_dealer"|"reply", listing_id?, label?, text?}`.

### 6.3 Services

| File | Change |
|---|---|
| `services/auth.service.ts` | `dealerRegister(data & {acceptedPolicies})` (G1). After `exchangeGoogleCode` succeeds, `POST /api/policies/accept` with the remembered agreement (`source: "sign_in"`), then `refreshUser()` (G2). |
| `services/policy.service.ts` (new) | `list()`, `accept(accepted, source)` |
| `services/waitlist.service.ts` (new) | `me()`, `join()` |
| `services/purchase-request.service.ts` | `createRequest({…, rcTransfer})`, `requestRcTransfer(id)`, `getForVehicle(id)`, with the 409 terms retry from §4.3 |
| `services/vehicle-history.service.ts` (new) | `record(vehicleId, action, items?, source)` |
| `services/chat.service.ts` | `shareDocument(threadId, documentId, kind)`, `sendDirectMessage(..., documentKind?)`, `requestDocuments(listingId, kinds, agentThreadId?)`, `askAgent(threadId)`, `feedback(messageId, value)` |
| `services/inspection.service.ts` (new) | `options`, `book`, `mine`, `cancel`, `forDealer` |
| `services/support.service.ts` (new) | `send(inquiry)`, always with `website: ""` |

All new calls go through `requestRoute`, which already returns `code` for the error handling above.

### 6.4 Screens and components

| Gap | Files |
|---|---|
| G1, G2 | `components/AuthPromptCard.tsx` (consent checkboxes, D5). New `components/policy/PolicyGate.tsx` mounted in `app/_layout.tsx` above `Stack`, driven by `user.pendingPolicies`. Non-blocking during a support session. |
| G3 | New `components/sell/ClosedLaunchSell.tsx`. `Sell.tsx` renders it when `!canSell(user)`. Map `dealer_only` to the waitlist screen if it still comes back. Drawer label from `sellNavLabel`. |
| G4 | New `components/vehicle/RegistrationCard.tsx` replacing `VechicleDetails.tsx:551–588` |
| G5 | New `components/vehicle/RcTransferOptIn.tsx`, `RcTransferTermsSheet.tsx`, `components/RcTransferProgress.tsx`. Wire into the car page (under "Request full purchase") and `Bookings.tsx` Offers for buyer and dealer. |
| G6 | New `components/vehicle/CarHistorySheet.tsx` and `components/chat/CarHistoryOfferCard.tsx`. The row lives in `RegistrationCard`. |
| G7 | New `components/chat/DealerAssistantCard.tsx` in `Messages.tsx` when `thread.counterpartyRole === "buyer"`. "Not now" is stored in AsyncStorage `h2m-chat:<uid>:assistant-dismissed:<thread>`, the same key as the web. Upload reuses `ChatAttachmentPicker` + `POST /api/chat/photo` (`kind=document`), then a direct message with `document_kind`. Shared documents render as chips via `ChatDocument`. |
| G8 | New `components/chat/AgentMessage.tsx` (bubble + label + feedback), `ListingCards.tsx`, `QuickReplies.tsx`, `ComparisonCard.tsx`, `AgentDocumentRequestCard.tsx`, `FlagNote.tsx`, `LinkedText.tsx` (routes §4.8 links with `chat-links.ts`). `Assistant.tsx` keeps both action types; `Messages.tsx` gets a header "Ask the agent". |
| G9 | New `components/vehicle/InspectionSheet.tsx` + a status card on the car page; dealer list in Bookings. Handle `?inspect=1` in `VechicleDetails`. |
| G10 | `constants/marketplace.ts` + `tailwind.config.js` values (01 §1.2); new `constants/motion.ts`; `components/ui/Button.tsx` variants `glow`/`wa`/`soft` (+ `outline` alias for `secondary`); `components/ui/Hand2MartWordmark.tsx` via `react-native-svg`; new `components/motion/OpeningIntro.tsx`; `app/_layout.tsx` (fonts, `SplashScreen.preventAutoHideAsync`, intro); `app.json` icon/splash/name; replace `blue-*` in the 12 files; fold `constants/theme.ts` into the tokens |
| G11 | New `components/help/ContactForm.tsx` in `Help.tsx`; new `constants/links.ts` (`WEB_ORIGIN = "https://app.hand2mart.com"`) used by Help and referrals (`DealerReferrals.tsx:31` falls back to `hand2mart.me` today) |
| G12 | Extract one `hooks/useChatSocket.ts` from `Messages.tsx` and `ChatAlerts.tsx`: 60 s watchdog, `dealer_verification` → `refreshUser()` |
| G13 | Store tokens with `expo-secure-store` (already a dependency), migrating once from AsyncStorage on first launch; keep AsyncStorage only on web |

**New dependencies** (all Expo-supported):
- `react-native-svg`: brand mark and intro panels.
- `@expo-google-fonts/inter` and `@expo-google-fonts/inter-tight`: type.

Nothing else; `expo-linear-gradient` is already installed.

### 6.5 Order of work

1. **Foundation + P0** (≈ 1 week): tokens, Button variants, `lib/` copy and types (§6.1–6.2), G1, G2, G3. Shipping the consent fixes first matters most. Building the new tokens first means the new screens don't need restyling later.
2. **RC and history** (≈ 1 week): G4, G5, G6.
3. **Chat and dealer facilitation** (≈ 1.5 weeks): G8, then G7, which builds on the new message renderer, then G12 and G13.
4. **Inspections, support, brand finish** (≈ 1 week): G9, G11, the rest of G10 (intro, icon, splash, restyle sweep).

Ship each step as an EAS `preview` build for QA. Since staging (hand2mart.me) also uses the production API, test against a local API (§7.2) before any production build.

---

## 7. Verification

### 7.1 Checked for this document (local stack, 13 Dec 2026)

**Stack:** API `5bb862e` on :3001 against a private Postgres 17 with seeded test accounts; engine `934d190` on :8090; web `7f31989` on :8080 (Vite dev). Test sign-ins used locally minted tokens. No production data was touched.

| Check | Result |
|---|---|
| Mobile app's dealer sign-up body (`email, password, firstName, dealershipName, businessAddress`, no `acceptedPolicies`) → `POST /api/auth/dealer/register` | `{"success":false,"code":"invalid_policies","error":"Agree to the Dealer Terms, Terms of Service and Privacy Policy to create a dealer account"}` → **G1 confirmed** |
| Buyer token → `POST /api/vehicles` | `403 {"code":"dealer_only", …}` → **G3 confirmed** |
| `GET /api/policies` | 4 documents, versions as in §4.1 |
| `GET /api/auth/health` | `nativeGoogleOAuthConfigured: true`: the native PKCE path the app uses is live |
| `GET /api/vehicles/:id` | `registration` payload in §4.4 |
| Web flows walked at 375 × 812 | intro, policy gate (buyer and dealer), car page registration card, Car History sheet, RC opt-in and terms, agent chat, closed-launch Sell, dealer assistant card. Screenshots in `screens/`. |
| API search for server-side policy enforcement | Only `/api/auth/profile` and `/api/policies/*` read pending policies → **G2's server half confirmed** |

Two caveats:
- **The mobile app's own web preview could not be captured on this PC.** Expo SDK 58 requires Node ≥ 22.13 (this machine has 22.11), and its static web renderer ran out of memory (8 GB heap) twice. The "mobile today" column is therefore from code reading, with file and line references.
- Use Node 22.13+ (or an EAS development build on a device) for the implementation work.

### 7.2 Local stack for implementing this

1. Run the API with a local Postgres and `BOOKING_DEPOSITS=off`, `VEHICLE_CHECK_PROVIDER=mock`, `INTERNAL_API_KEY=<local>`, `AGENT_ENGINE_URL=http://localhost:8090`.
2. Run the engine with `NODE_BACKEND_BASE_URL=http://localhost:3001` and `NODE_BACKEND_API_KEY` set to the same internal key. Without it, seller checks and spec lookups return 401.
3. Start the app with `EXPO_PUBLIC_API_BASE=http://localhost:3001` on web, or `EXPO_PUBLIC_NATIVE_API_BASE=http://<LAN IP>:3001` on a device.
4. Private chat documents open only for UUID account ids (API `canReadChatDocument`). Seed UUID test users for G7 checks.
5. Uploads need an S3-compatible endpoint (`R2_ENDPOINT`, `R2_FORCE_PATH_STYLE=true`).

### 7.3 Acceptance checks per gap

| Gap | Done when |
|---|---|
| G1 | A new dealer signs up in the app; `policy_acceptances` has 3 rows with source `dealer_signup`. Unticked box → button disabled. |
| G2 | A user with pending policies sees the gate on launch and can do nothing else until they agree or sign out. Agreeing calls `/api/policies/accept` and the gate closes. A version bump on the API re-opens it. Google sign-in records `source: "sign_in"`. |
| G3 | A buyer opening Sell sees D3, joins the waitlist, and sees the joined state after a restart. A dealer sees the wizard. |
| G4 | The car page shows the badges and rows for `verified`, `mismatch` and `pending`, and the records rows only when `recordsCheck` is set. |
| G5 | Tick, Decline → unticked. Tick, I agree → acceptance recorded, request created with RC. Steps update on the buyer's and dealer's offer cards after an admin edit. A forced 409 reopens the sheet once. |
| G6 | Opening the sheet records `view`; Continue records `pay` with the chosen items; the owner and admins never see the row; the chat offer card opens the same sheet with `source: chat`. |
| G7 | The buyer asks "RC bhej do" in a direct chat → the dealer sees the card → Share RC sends a `shared_document` → the card clears that kind. Upload service record → the buyer sees an "Open service record" chip. Not now persists per thread. |
| G8 | Cards, quick replies, Confirm/Cancel, comparison, document request note, history offer and flag notes render. `app.hand2mart.com/vehicles/<id>` in a reply opens the car screen. Feedback toggles. |
| G9 | Book, see Requested, cancel; `inspection_exists` and `slot_taken` show their messages; `?inspect=1` opens the sheet. |
| G10 | No `market-forest`/`lime`/`blue-*` left (grep). Icon and splash are brand assets. The intro runs once per cold start and never with Reduce Motion or a deep link. One `glow` per screen. |
| G11 | The form returns an `H2M-` reference. `rate_limited` shows its banner. No staging links. |
| G12 | Kill the network for 70 s, restore: the socket reconnects without reopening the screen. |
| G13 | After upgrade the user stays signed in; AsyncStorage holds no token on Android or iOS. |

---

## 8. Open decisions for the owner

1. **Brand switch.** Move the app from forest/lime to the web's cobalt/navy (recommended in 01 §1).
2. **App identity.** Rename `H2M_native` to "Hand2Mart" (cosmetic, safe). Whether to change the Android package `com.kaushik2709.H2M_native` before the first store release: changing it later means a new store listing.
3. **Server-side consent.** Should the API refuse writes (`409 policies_pending`) for accounts with pending policies? That would protect against old app builds. This is a small API PR, separate from this repo.
4. **Push notifications.** They need a device-token table and a sender in the API before the app can register for push.
5. **Car History price and payment.** Payments are `not_open`. The app ships the same "request recorded" state as the web until the gateway is chosen.

## 9. What this PR changes

This PR adds documentation only: `docs/mobile-parity/` and a link from the repo README. **No app code, configuration or dependency changes.** The change set above is the plan for follow-up PRs.
