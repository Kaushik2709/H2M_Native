# 04 · Technical update: the 14 Dec payments round (15 Dec 2026)

This document updates [02-technical.md](02-technical.md) for the web PRs merged since that audit. It also adds the mobile work they create, as gaps **G14–G23**, plus three backend gaps (**B1–B3**) and one engine gap (**E1**). Design references (**D13–D21**) point to [03-update-design.md](03-update-design.md).

## 0. What changed since 13 Dec

| Repo | Range | PRs | Size |
|---|---|---|---|
| Web `hand2mart-wheels-hub` | `7f31989..6a0a1f3` | #33 *Cashfree checkout, paid reservations, Car History report, dealer plans, admin payments and announcements*; #34 *release fixes* (localhost removed from the bundle; Payments and Plan tabs only while payments are on) | 73 files, +8,356 |
| API `H2M-MVP-1-backend` | `5bb862e..06cbe7c` | #31 *Cashfree payments, dealer plans, payouts reserve and announcements (SQL 015, 016)* | 74 files, +10,314 |
| Engine `h2m-agentic-engine` | none (`934d190`) | — | — |
| Mobile `h2m-native` | `05fd524` (docs only, #1) | — | — |

**Status:** both PRs reached `prod1` and `main` on 14 Dec.
- Everything is behind **`PAYMENTS_ENABLED`**, off in production.
- `PAYMENTS_ALLOWLIST` limits payments to named test accounts once sandbox keys are set.
- `purchase_payments` (full price through Hand2Mart) is **off by default** pending an owner decision.
- The full plan, the money flows and the Cashfree facts are in `Docs/Payments-Dec2026/00-Payments-Plan.md` and Appendices A and B (the owner's docs folder, outside this repo).

**Not in the round:** nothing for the mobile app. The plan's §10 lists "push and banners in the mobile app" as later work.

---

## 1. Web app structure: what was added

| Kind | Files (web `src/`) | Purpose |
|---|---|---|
| Routes | `/vehicles/:id/history` → `pages/VehicleHistoryReport.tsx`; `/payment/return` → `pages/PaymentReturn.tsx` (both signed-in) | Report screen; status page after a redirect or a pending payment |
| Checkout | `hooks/useCheckout.tsx`, `services/cashfree.ts` (lazy `@cashfreepayments/cashfree-js`, `redirectTarget: '_modal'`), `components/payments/PhoneDialog.tsx` | One flow for every purchase: create order → phone if needed → Cashfree → **always verify** |
| Buyer | `components/payments/ReserveCard.tsx`, `ReservationStatus.tsx`, hooks `useCarReservation`, `useHistoryAccess`; the paying `CarHistoryModal.tsx`; `components/profile/PaymentsTab.tsx` | D14–D18 |
| Dealer | `components/dealer/DealerPlanTab.tsx`, `components/payments/PlanCard.tsx` | D19 |
| Announcements | `components/announcements/{AnnouncementBanner,AnnouncementCard,PushOptInRow}.tsx` + `announcements.css`, `hooks/usePushOptIn.ts`, `public/sw.js` (push only, no caching) | D20, D21 |
| Config | `store/platformConfigSlice.ts` (`paymentsOf`, selectors), `usePayments()` | Show/hide everything from `GET /api/payments/config` |
| Pure rules (copy to the app) | `lib/payments.ts`, `lib/checkout.ts`, `lib/plans.ts`, `lib/announcements.ts` | §4.3 |
| Admin | `components/admin/PaymentsPanel.tsx` (+ `payments/*`), `PlansPricingPanel.tsx` (+ `pricing/*`), `AnnouncementsPanel.tsx` | Payments, plans and prices, announcements. **These stay web-only** (02 §3: the app's admin tools are for support, not finance). |
| CSP | `vercel.json` | Allows Cashfree's SDK, frames and API |

**How the site decides what to show:**
- `enabled = config.enabled` (true only for this viewer: the switch, the keys and the allowlist must all pass).
- Each `features.*` flag is false unless `enabled` is true.
- The config is fetched again when the signed-in user changes, and when an order is refused with `payments_off`, `not_allowlisted` or `feature_off`.

---

## 2. API contracts the app must follow

Responses use `{success, data}`. Errors are `{success: false, error, code, ...extra}`, with `extra` at the **top level** (for example `field`, or `data.pricePaise` on a 402).

### 2.1 Payments config: `GET /api/payments/config` (optional sign-in)

```json
{"enabled":true,"provider":"cashfree","environment":"sandbox","allowlisted":true,
 "features":{"carHistory":true,"reservation":true,"purchase":false,"plans":true},
 "prices":{"carHistoryFeePaise":29900,"reservationTokenPaise":{"car":200000,"bike":200000},
           "reservationIncludesHistory":true,"reservationHours":72},
 "bookingDeposits":"off"}
```

That is the local response on 15 Dec, with the sandbox on.
- **The allowlist uses the token's email.** The app must send its Bearer token, or allowlisted testers never see payments. Today's `paymentService.getConfig()` uses a plain `fetch` with no token (`services/payment.service.ts:13`).
- **`keyId` is gone and `provider` is always `"cashfree"`.** The app's `PaymentConfig` type (`provider: "razorpay" | null`) is stale. Nothing reads `provider`, so this is a type fix only.
- **`bookingDeposits` is unchanged** (the Razorpay wallet deposit), so the app's existing "Reserve ₹1,000" logic keeps working. Production is `off`.
  - When `features.reservation` is on, hide the wallet deposit as the web does. The backend does not switch it off by itself.

### 2.2 Orders: create and verify

**`POST /api/payments/orders`** with `{purpose, vehicle_id?, purchase_request_id?, plan_id?, phone?}`:

| `purpose` | Needs |
|---|---|
| `car_history` | `vehicle_id` |
| `reservation` | `vehicle_id` |
| `purchase` | `purchase_request_id` |
| `plan` | `plan_id` |

Response, HTTP 201: `{orderId, paymentSessionId, environment, amountPaise, currency, lineItems[{code, label, amountPaise, refundable}], expiresAt, purpose}`.
- An identical open order under 20 minutes old is returned again; orders live for 30 minutes.

Errors, in the order the server checks them:

| Status | Code | Meaning |
|---|---|---|
| 409 | `payments_off` | payments are switched off |
| 403 | `impersonation_forbidden` | admin support session |
| 403 | `not_allowlisted` | account not on the test list |
| 400 | `invalid_field` (`field`) | a bad id, purpose or phone |
| 409 | `feature_off` | this kind of payment is off |
| 409 | `own_listing` | the buyer owns the car |
| 409 | `already_paid` | report already bought |
| 409 | `already_reserved` | the buyer already holds it |
| 409 | `vehicle_unavailable` | sold, withdrawn or held |
| 409 | `invalid_status` | the purchase request isn't approved, or the deadline passed |
| 403 | `dealer_only` | plans are for dealers |
| 409 | `free_plan` | nothing to pay |
| 400 | `phone_required` | add a mobile number (D13) |
| 502 | `gateway_error` | Cashfree failed |

Phone rule: a valid number already on the account wins. Otherwise the sent `phone` (10 digits starting 6–9; `+91`, `91` or `0` allowed) is checked and **saved to the profile**.

**`POST /api/payments/orders/:id/verify`** (`{}`) returns `{orderId, purpose, status, fulfilled, result?, lastPayment?{status, method}}`.
- `status` is one of: `created`, `active`, `paid`, `failed`, `expired`, `cancelled`, `partially_refunded`, `refunded`.
- `result` holds one of `carHistory{status}`, `reservation{bookingId, expiresAt}`, `purchase{purchaseRequestId, status}`, `subscription{planCode, endsAt}` or `refund{reason, amountPaise, status}`.
- Example, from the local sandbox reservation on 15 Dec:
  ```json
  {"status":"paid","fulfilled":true,"result":{"reservation":{"bookingId":"176d…","expiresAt":"2026-12-17T19:29:29.000Z"}},"lastPayment":{"status":"SUCCESS","method":"upi"}}
  ```
- `GET /api/payments/orders/:id` and `GET /api/payments/me` return orders as `{id, purpose, status, amountPaise, refundedPaise, lineItems, createdAt, paidAt, vehicle?{id,title}, plan?{code,name}, transactions[], refunds[{id, amountPaise, status, reason, channel, createdAt, processedAt}]}`.
  - `/me` lists the latest 50, leaving out `created` and `failed`.

### 2.3 Reservations

- `GET /api/payments/reservations/current?vehicle_id=` → `{reservation: {bookingId, status, expiresAt, tokenPaise, orderId} | null}`.
- `POST /api/payments/reservations/:bookingId/cancel` → `{bookingId, status: "cancelled", refund: {id, amountPaise, status} | null}`. Only the token is refunded, never the report fee. Errors: `404 not_found`, `409 booking_not_active`, `403 impersonation_forbidden`.
- **The app's existing `PATCH /api/bookings/:id/cancel` also works** on a paid reservation: it refunds the token through the gateway (API `booking-wallet.ts:366`). But bookings don't say whether they were paid online (`payment_request_id` isn't serialized), so the app can't word them correctly. See **B2**.
- A paid reservation sets the car's existing `sale_status` to `reserved`, and the dealer and the buyer are notified.

### 2.4 Car History report

- `GET /api/vehicles/:id/history-report` → `{vehicle{id,title}, paidAt, sections[{key, title, status: ready|pending, items[{label, value}]}], pending}`.
- Section keys: `registration`, `insurance`, `loan_challans`, `service_condition`, `documents`.
- Locked: **402** `{code: "history_locked", error: "Buy this car's H2M Car History report to see it.", data: {pricePaise}}`. A 200 means the buyer owns it; the web uses this as the "already paid" check.

### 2.5 Plans

- `GET /api/plans` (public) → `{plans[{id, code, name, tagline, pricePaise, billingMonths, features[], limits, highlight, sortOrder}]}`. Seeded: `listed` 0, `partner` 149900 (highlight), `pro` 399900.
- `GET /api/dealer/subscription` (dealer) → `{current: {planCode, planName, status, source, startsAt, endsAt} | null, history[]}`. `null` means Listed.

### 2.6 Announcements and push

- `GET /api/announcements/active` (optional sign-in) → `{announcements[{id, title, body, ctaLabel, ctaUrl, style, startsAt}]}`, at most 3, filtered by audience: dealers see `all` + `dealers`, buyers `all` + `buyers`.
  - `style`: `{theme, animation: spring|slide|glow|confetti, layout: card|banner, accent?, background?, textColor?, emoji?, imageUrl?}`.
- `GET /api/push/config` → `{enabled, publicKey}`. `POST`/`DELETE /api/push/subscribe` takes a **browser Web Push subscription only**: `endpoint` must be an https URL on FCM-web, Mozilla, Apple web push or WNS.
  - An Expo push token is refused with `400 invalid_field` (`field: endpoint`). See **B1**.
  - Push is sent only for announcements. Payment notifications are in-app only.

### 2.7 Notifications the round added (`actionUrl` values)

| Notification | Buyer `actionUrl` | Dealer `actionUrl` |
|---|---|---|
| Car reserved / New paid reservation | `/vehicles/<id>` | `/dealer-dashboard?tab=inbound` |
| Reservation cancelled / refunded / ended | `/vehicles/<id>` | `/dealer-dashboard?tab=inbound` |
| Purchase paid | `/vehicles/<id>` | `/dealer-dashboard?tab=purchase-requests` |
| Payment refunded / Refund processed | `/profile?tab=payments` | — |
| Plan active | — | `/dealer-dashboard?tab=plan` |
| Announcement (`type: system`, `data.type: "announcement"`) | `ctaUrl` when it is a site path; an https link is in `data.url` | same |

---

## 3. Cross-repo finding: the agent contradicts paid reservations (E1)

The engine was not changed. It still decides booking answers from `bookingDeposits` only (`internal/agents/mediator/mediator.go:368`, `confirm.go:109`, `buyer/policy.go:100`).

With paid reservations **on** and `bookingDeposits` **off** (the production setting), I asked the agent on the local stack, as a buyer on a live car: *"I want to reserve this car. Can I pay the booking token here?"* Its reply:

> "Hand2Mart can't take a booking deposit online right now, so the car isn't reserved and nothing was charged. You can still ask for a *test drive*, or say *place order* …"

The car page offered "Reserve for ₹2,299" at the same moment, so the two apps and the agent disagree once payments open.

**Fix (engine, one small PR before payments open):**
- Read `features.reservation` and `prices` from the same config call (`internal/integrations/nodebackend/payments.go`).
- When reservations are on, answer reserve/book/token requests with the price breakdown (₹2,000 refundable token + ₹299 report) and an action that opens the car's reserve card. **Never take the payment inside chat.** Use either:
  - a new turn-action type `reserve` `{listing_id, label: "Reserve for ₹2,299"}`, or
  - a link `/vehicles/<id>?reserve=1`.
- Both clients then render it: the web as a button, the app via §4.6.

---

## 4. Mobile implementation

### 4.1 Gap register (continues 02 §5)

**P0 (stops an app release that has payments):**

| ID | Gap | Evidence | Size | Design |
|---|---|---|---|---|
| **G14** | The payments config is read without the token (allowlist never matches), the type is stale, and the wallet "Reserve ₹1,000" isn't hidden when paid reservations are on | `services/payment.service.ts:4–17`, `VechicleDetails.tsx:143–150, 941` | S | D14 |
| **G15** | No checkout: no Cashfree SDK, no order → pay → verify flow, no phone sheet, no payment status screen | no `/api/payments/orders` anywhere in the app | M (+ spike) | D13 |

**P1 (the parity the owner asked for):**

| ID | Gap | Evidence | Size | Design |
|---|---|---|---|---|
| **G16** | Paid reservation: no Reserve card, no reserved state, no cancel through `/payments/reservations/*`, wallet wording on paid bookings | `VechicleDetails.tsx:941–950`, `Bookings.tsx` | M | D14, D15 |
| **G17** | Car History purchase and report screen (`history-report`, 402 lock) | none | M | D16 |
| **G18** | Pay to complete the purchase, behind `features.purchase` | none | S | D17 |
| **G19** | Payments and refunds list (`/payments/me`, refund reasons in words) | none | S | D18 |
| **G20** | Dealer plan screen (`/plans`, `/dealer/subscription`, `purpose: plan`) | none | S–M | D19 |
| **G22** | A notification tap doesn't open anything (`actionUrl` unused); no icons for the new kinds | `Notifications.tsx:194` | S | D21 |

**P2:**

| ID | Gap | Evidence | Size | Design |
|---|---|---|---|---|
| **G21** | Announcement card/banner with themes and animations | none | M | D20 |
| **G23** | Push notifications in the app. **Blocked on B1** | `push/subscribe` refuses app tokens | M after B1 | D21 |

**Backend and engine** (separate PRs in those repos):

| ID | Gap | Size |
|---|---|---|
| **E1** | The agent says deposits are off while paid reservations are on (§3) | S–M |
| **B1** | Push for the app: add `POST/DELETE /api/push/devices` `{token, platform: ios\|android, provider: expo}`, a `device_push_tokens` table, and an Expo push sender used by announcements and the key events (paid reservation, purchase request, dealer reply). Today only Web Push exists. | M |
| **B2** | Add `paidOnline: boolean` and `paymentOrderId` to `serializeBooking`, so apps can word paid reservations ("comes back to your payment method", not "wallet") and pick the right cancel call | S |
| **B3** | *Only for Plan B in §4.2:* let `POST /api/payments/orders` take `return_url` for allowlisted app schemes (as `NATIVE_APP_CALLBACKS` does for Google sign-in). Today the return URL is always `${FRONTEND_URL}/payment/return` (API `orders.ts:317`). | S |

### 4.2 Checkout on mobile

**Plan A: Cashfree's React Native SDK.** From Cashfree's current docs, read 15 Dec 2026:
- **Package:** `react-native-cashfree-pg-sdk`, latest 2.5.1. Cashfree says it is compatible with Expo, with `npx expo prebuild` mandatory, so it needs a **development build** (`expo-dev-client`), not Expo Go. It links an Expo sample.
- **Session and payment:** `new CFSession(paymentSessionId, orderId, CFEnvironment.SANDBOX | PRODUCTION)`, then `CFPaymentGatewayService.doWebPayment(session)` (web checkout), or `doUPIPayment(new CFUPIIntentCheckoutPayment(session, theme))` (UPI Intent).
- **Callbacks:** register `CFPaymentGatewayService.setCallback({ onVerify(orderId), onError(error, orderId) })` before paying; `removeCallback()` on unmount.
- **iOS:** add the UPI app schemes to `LSApplicationQueriesSchemes`. In Expo, set them in `app.json` → `expo.ios.infoPlist`.
- **Minimums:** Android SDK 19+, iOS 10.3+.
- **No `return_url` is used by the SDK flows.** Cashfree's docs say to always verify the payment status from your server. Our verify endpoint already does that.

The app flow, one `hooks/useCheckout.ts` mirroring the web hook:
1. `POST /orders`. On `phone_required`, show the phone sheet and post again.
2. `setCallback`, then `doWebPayment` (or `doUPIPayment` on Android when the user picks UPI).
3. On `onVerify` or `onError`, call `POST /orders/:id/verify`, re-checking at 1.5 / 3 / 5 s while pending.
4. Show the D13 outcome; a pending result goes to the payment status screen.
5. On app foreground (`AppState` → active) with an order still open, verify again.

**Risk.** The app runs React Native 0.88, which is New Architecture only. Cashfree's page doesn't say whether the SDK supports the New Architecture or relies on the interop layer.
- **Step 0 is a 1–2 day spike:** an EAS development build with the SDK, one sandbox payment by UPI collect (`testsuccess@gocash`) and one by card, on Android and iOS.

**Plan B, if the spike fails:** a small signed-in web page (e.g. `/payment/app-checkout?order_id=`) that runs the existing JS checkout with `redirectTarget: '_self'`.
- The app opens it with `WebBrowser.openAuthSessionAsync(url, 'h2mnative://payment/return')`.
- Cashfree returns to `h2mnative://payment/return?order_id=…` through B3, then the app verifies as above.

**Store billing (needs an owner and legal check before release).** The stores treat money differently by what is bought:
- **Real-world goods and services** (the reservation token, the car purchase) are outside Apple In-App Purchase (App Review 3.1.3(e)) and Google Play Billing, so Cashfree is fine for them.
- **Digital content or features used inside the app** generally falls under 3.1.1 (Apple) and Google Play's payments policy, which in India also allows user-choice billing. That covers the **₹299 Car History report** read in the app, and **dealer plans** that unlock in-app features.

Options for the owner (§8):
- **(a)** First app release takes in-app payments only for reservations and purchases. Report and plan purchases stay on the web. Confirm with App Review whether showing a web-bought report in the app is allowed.
- **(b)** Offer IAP / Play Billing for those two, at the store fee.
- **(c)** Ask Apple and Google for a ruling on a dealer B2B plan.

The reservation bundles the report fee into one payment, so under (a) the app should request reservations **without** the report line. That needs a request flag (`include_history: false`) or the admin setting `reservation_includes_history` off for app orders: a small API change, to decide with the owner.

### 4.3 Shared rules to copy from the web (no rewrite)

These extend 02 §6.1. Copy into the app's `lib/`:

| Module | What to take | Caveat |
|---|---|---|
| `payments.ts` | `formatPaise`, status and refund labels, `refundReasonLabel(reason, 'buyer')`, `paymentError`, `reservationBreakdown`, `activeReservation`, `untilText`, `indianMobile` | Uses `toLocaleString('en-IN')`: Hermes needs Intl (on by default in current React Native) |
| `checkout.ts` | `checkoutOutcome`, `shouldRecheck`, `RECHECK_DELAYS_MS`, `outcomeNotice`, `CONFIG_REFUSALS` | `paymentReturnHref` and `returnLinks` are web routes: map them through §4.6 |
| `plans.ts` | `planPriceText`, `billingPeriodText`, `sortPlans`, `planActionFor`, `isCurrentPlan` | pure |
| `announcements.ts` | `bannerPalette`, `readableOn`, `contrast`, `confettiPieces`, `entryAnimation`, `unseenQueue`, `ctaTarget` | `createSeenStore` expects a synchronous store, so preload AsyncStorage into a Map. `ctaTarget` uses `URL`, so check the Hermes URL support or add a polyfill. Gradients are CSS strings, so parse them into `expo-linear-gradient` stops. Skip the admin-only `draftProblem` / `graphemeLength`. |
| `store/platformConfigSlice.ts` | `paymentsOf()` (normalising the config) | pure |

`lib/push.ts` is browser-only. Replace it with `expo-notifications` once B1 exists.

### 4.4 Files to add or change

| Gap | Files |
|---|---|
| G14 | `services/payment.service.ts` (authenticated `requestRoute`, new type, `features`, `prices`); a `PaymentsProvider` (or a field on `AuthContext`) that reloads on user change; hide wallet "Reserve ₹1,000" when `features.reservation` |
| G15 | `react-native-cashfree-pg-sdk` + `expo-dev-client`; `app.json` (`ios.infoPlist.LSApplicationQueriesSchemes`); new `hooks/useCheckout.ts`, `services/payments.service.ts` (orders, verify, me, reservations, plans), `components/payments/PhoneSheet.tsx`, `app/payment/[orderId].tsx` (status screen); `eas.json` stays as it is (the `development` profile already has `developmentClient: true`) |
| G16 | New `components/payments/ReserveCard.tsx`, `ReservationStatus.tsx`; `VechicleDetails.tsx` (replace lines 941–950, poll `reservations/current` on focus); `Bookings.tsx` wording (after B2) |
| G17 | The sheet from 02 G6 gets the price line and paid state; new `app/vehicle-history/[id].tsx` (report) |
| G18 | `Bookings.tsx` Offers card (buyer): "Pay to complete the purchase" behind `features.purchase` |
| G19 | New `app/payments.tsx` + a row in `Profile.tsx` |
| G20 | New `app/dealer-plan.tsx`, `components/payments/PlanCard.tsx` + a row in the dealer's `Profile.tsx` |
| G21 | New `components/announcements/AnnouncementHost.tsx` (mounted in `app/_layout.tsx` after `OpeningIntro` and `PolicyGate`), `AnnouncementCard.tsx`, `AnnouncementBar.tsx`, `services/announcement.service.ts` |
| G22 | `app/(drawer)/(tabs)/Notifications.tsx` (open `actionUrl` via §4.6; icons by type) |
| G23 | `expo-notifications`, the permission flow (D21), `POST /api/push/devices` (B1), a notification-tap router (§4.6) |

### 4.5 Types (`types/index.ts`)

- **New:** `PaymentsConfig`, `PaymentOrder`, `PaymentRefund`, `CheckoutOutcome`, `Reservation`, `HistoryReport{sections}`, `Plan`, `DealerSubscription`, `Announcement{style}`.
- **`Booking`** += `paidOnline?`, `paymentOrderId?` (after B2), `feeAmount?`.
- **`NotificationItem`:** already has `actionUrl` and `data`; read `data.url` for announcements.

### 4.6 One link router for every web path

This extends 02 §4.8. Agent replies, notifications, announcement CTAs and payment results all carry **web paths**. Route them through one function (`lib/app-links.ts`) used everywhere:

| Web path | App screen |
|---|---|
| `/vehicles/:id` | car (`/components/VechicleDetails?id=`) |
| `/vehicles/:id?inspect=1` | car + inspection sheet (02 G9) |
| `/vehicles/:id?reserve=1` (E1) | car, scrolled to the Reserve card |
| `/vehicles/:id/history` | report (D16) |
| `/vehicles?type=…` | Cars / Bikes with the filter |
| `/payment/return?order_id=` | payment status (D13) |
| `/profile?tab=payments` | Payments (D18) |
| `/profile?tab=requests` | Bookings → Offers (buyer) |
| `/dealer-dashboard?tab=inbound` or `/dealer?tab=inbound` | Bookings (dealer) → Reservations |
| `/dealer-dashboard?tab=purchase-requests` | Bookings (dealer) → Offers |
| `/dealer-dashboard?tab=plan` | Plan (D19) |
| `/sell` | Sell (closed-launch screen for non-dealers, 01 D3) |
| `/chat?thread=` | Messages / Assistant thread |
| anything else on our hosts | in-app browser |

Our hosts: `app.hand2mart.com`, `hand2mart.me`, `hand2mart.com`, and localhost in development.

---

## 5. Updated order of work

This replaces 02 §6.5. It assumes one developer; the weeks are estimates.

| Step | Contents | Est. |
|---|---|---|
| **0** | Cashfree SDK spike in an EAS dev build on RN 0.88 (§4.2); upgrade Node to ≥ 22.13 for Expo SDK 58 | 1–2 days |
| **1** | Tokens and Button variants (01 §1–3, adds `danger-outline`), shared `lib/` and types, **G1, G2, G3** (consent and closed launch), **G14** | ≈ 1 week |
| **2** | RC and history: **G4, G5, G6**, plus payments core: **G15, G16, G17, G19** | ≈ 2 weeks |
| **3** | Chat and dealer facilitation: **G8, G7, G12, G13**, plus **G22** (notification taps); **E1** in the engine in parallel | ≈ 1.5 weeks |
| **4** | Inspections, support, brand finish: **G9, G11, G10**, plus **G20, G21** | ≈ 1.5 weeks |
| **5** | When the owner decides: **G18** (purchase payment), **G23** after **B1** | ≈ 1 week |

**Total:** about 7 weeks to full parity. The payments work adds about 2.5 weeks to the 13 Dec plan. Videos 2, 3 and 5 depend on steps 2 and 3 ([05-video-production-plan.md](05-video-production-plan.md) §2).

---

## 6. Verification

### 6.1 Checked for this document (local stack, 15 Dec 2026, no production data)

**Stack:**
- API `06cbe7c` with SQL 015 and 016 applied to a private Postgres.
- Web `6a0a1f3`.
- Engine `934d190`.
- Cashfree **sandbox** keys from the API's local `.env`, never printed.
- Buyer, dealer and admin test accounts with locally minted tokens.

| Check | Result |
|---|---|
| `GET /api/payments/config` | The shape in §2.1 (`enabled`, `allowlisted`, features, prices, `bookingDeposits: off`) |
| Car page as buyer | Reserve card "Reserve for ₹2,299"; tapping it opened Cashfree's sandbox checkout with the buyer's saved number (`web-14`) |
| Sandbox payment (UPI collect `testsuccess@gocash`, then Cashfree's simulator → SUCCESS) and `POST /orders/:id/verify` | `status: paid, fulfilled: true`; booking held for 72 h; car page "Reserved for you until …" (`web-15`); status page "Paid ₹2,299" (`web-16`) |
| Dealer side | Notification "New paid reservation … Hand2Mart holds the token." (`web-20`); Reservations "reserved, deposit held · ₹2000" with Mark as sold / Release (`web-21`) |
| Report, Payments, Plan, banner | The report with ready and pending sections (`web-17`), Payments with a refund reason in words (`web-18`), Plan "Partner · Active until 14 Jan 2027" (`web-19`), festive banner (`web-22`), from the 14 Dec test data |
| Agent turn "I want to reserve this car…" | The deposits-off reply quoted in §3 → **E1 confirmed** |
| App code | Config fetch without token, stale type, Reserve ₹1,000 path, notification tap → **G14, G16, G22 confirmed by reading** |

**Not checked:** the Cashfree React Native SDK inside this app. That needs an EAS development build on a device (Step 0), and Expo SDK 58 needs Node ≥ 22.13 (this PC has 22.11). Push delivery was not checked either (B1 doesn't exist yet).

### 6.2 Acceptance checks

All payment checks run on the **sandbox** with allowlisted accounts.

| Gap | Done when |
|---|---|
| G14 | An allowlisted tester sees payments; a non-allowlisted account and a signed-out viewer don't; "Reserve ₹1,000" never shows when `features.reservation` is on |
| G15 | Card, UPI collect (`testsuccess@gocash`) and net banking (code `3333`, from the plan's test notes) all end at the right D13 outcome. Killing the app during payment and reopening it lands on the payment status screen with the verified result. A `phone_required` account is asked once and the number is saved. |
| G16 | Reserve → reserved until +72 h. Cancel refunds the token (the order is `partially_refunded` when the report was included). The car is released. Expiry hides the box without a reload. |
| G17 | A locked report shows the price; paying unlocks it; a second purchase is refused with `already_paid`; pending sections read "Being prepared by our team" |
| G18 | With `purchase_payments` on: an approved request → pay by net banking → request `completed`, car `sold`. With it off, nothing shows. |
| G19 | Every order and refund from `/payments/me` with reasons in words; pull to refresh |
| G20 | A dealer subscribes to Partner → "Active until …"; buyers never see the screen |
| G21 | Each theme × animation renders. Reduced Motion gives a fade. Shown once per id across restarts. A CTA path opens the app screen. |
| G22 | Tapping each new notification kind opens the screen in §4.6 |
| E1 | With reservations on, "reserve this car" gets the breakdown and a reserve action, never "deposits are off" |

---

## 7. Owner decisions

**Carried over from `Docs/Payments-Dec2026/00-Payments-Plan.md` §2:**
1. Full purchase through Hand2Mart vs "buyer pays you directly" (Dealer Terms, Easy Split, TCS/TDS). This decides G18 and video 3's script.
2. Prices: report ₹299, token ₹2,000, hold 72 h vs 24 h. The app reads them from config, but videos and store screenshots show them.
3. The founding Partner period, plan prices and features.

**New:**

4. **Store billing** for the report and dealer plans inside the app (§4.2: options a, b or c), and whether app reservations should leave out the report fee.
5. **Push in the app** (B1): approve the API work, Expo push service.
6. **The engine fix (E1)** before payments open to anyone. Otherwise the agent tells allowlisted testers that deposits are off.

## 8. What this PR changes

Documentation only:
- `03-update-design.md`, `04-update-technical.md` and `05-video-production-plan.md`;
- 11 new web screenshots (`screens/web-12…22`);
- an updated pack README.

**No app code, configuration or dependency changes.**
