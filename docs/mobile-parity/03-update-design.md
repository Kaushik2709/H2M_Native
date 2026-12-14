# 03 · Design update: payments, plans and announcements (15 Dec 2026)

This update extends [01-design.md](01-design.md) with what the web app gained in the **14 Dec payments round**. The design items continue the numbering: **D13–D21**. The technical side is in [04-update-technical.md](04-update-technical.md).

| | Web PR | Merged into `prod1` and `main` |
|---|---|---|
| Site | [hand2mart-wheels-hub#33](https://github.com/Hand2MartIndia/hand2mart-wheels-hub/pull/33) + review fixes [#34](https://github.com/Hand2MartIndia/hand2mart-wheels-hub/pull/34) | 14 Dec, `6a0a1f3` |
| API | [H2M-MVP-1-backend#31](https://github.com/Hand2MartIndia/H2M-MVP-1-backend/pull/31) | 14 Dec, `06cbe7c` |
| Engine | no change since `934d190` | — |

**What is live:** everything below is behind `PAYMENTS_ENABLED`, which is off in production. Allowlisted test accounts can see it once the sandbox keys and `PAYMENTS_ALLOWLIST` are set.

**Screenshots:** `web-12` to `web-22`, taken from a local build of `main` at 375 px wide. The API ran against the Cashfree **sandbox**, with a sandbox reservation paid by Cashfree's test UPI handle. Nothing touched production.

The brand, tokens and CTA variants in 01 §1–§3 still apply. The payments round added **no new tokens**. Its only new styles are the announcement themes in D20.

---

## 1. Accent rules for payment screens

The new web screens follow 01 §3 with three additions:

| Rule | Spec |
|---|---|
| Money actions are `primary`, never `glow` | "Reserve for ₹2,299", "Continue to payment", "Pay ₹299", "Pay to complete the purchase" and "Subscribe" (highlighted plan) are solid cobalt `#2463EB`. The car screen's one `glow` stays on "Ask about this car". |
| New `danger-outline` variant | For "Cancel reservation": white fill, text `#DC2828`, 1 dp border `#DC2828` at 25 %. Filled red stays for the final confirm only. |
| Status tones | Paid / Ready: green on `#EBFAF0`. Awaiting / Confirming / Being prepared: amber `#DB7706` on `#FEF5E1`. Failed / Refund failed: red `#DC2828` on `#FEF1F1`. Refunded / Cancelled / Expired: neutral (`#5E6678` on `#F5F5F0`). Badges are uppercase, 11 sp, 700, tracking 0.06 em, pill. |
| Announcements may leave the palette | Inside the banner only, the admin's theme replaces the brand accent (D20). Nothing else on screen changes colour. |

---

## 2. New screens and components

UI text is quoted from the web source, word for word. ₹ amounts and hours are **admin settings**, not constants: ₹2,000 token, ₹299 report and 72 h are today's defaults (API `payment_settings`) and still need the owner's sign-off. Always render the amounts from `GET /api/payments/config` → `prices`.

### D13 · Checkout: launcher, phone sheet and result

<img src="screens/web-14-cashfree-checkout.jpg" width="220" alt="Cashfree sandbox checkout opened from the reservation card">

**Flow (one hook, `useCheckout`, used by every pay button):**
1. **Start.** The button shows "Opening checkout…". The app creates the order (`POST /api/payments/orders`).
2. **Phone needed.** If the API answers `phone_required`, open the **phone sheet** (below), then create the order again with `phone`.
3. **Pay.** Cashfree's native checkout opens: its web checkout, or UPI Intent on Android, from the React Native SDK (04 §4.2). Our button shows "Paying…".
4. **Verify, always.** When the SDK hands back (`onVerify` or `onError`), the button shows "Checking your payment…" and the app calls `POST /api/payments/orders/:id/verify`. It re-checks after 1.5 s, 3 s and 5 s while the result is pending. The SDK's own result is never trusted.
5. **Result.** Show a toast or sheet using the web's titles:

| Outcome | Title | Body |
|---|---|---|
| paid | "Paid" | per purpose (D14, D16, D17, D19) |
| refunded | "Payment refunded" | "Your payment went through but couldn't be used, so it's being refunded to your payment method." |
| pending | "Confirming your payment" | "We're still confirming your payment with the bank. This can take a few minutes; nothing more is needed from you." Then open the **Payment status** screen (below). |
| failed | "The payment didn't go through" (red) | "The payment didn't go through. You can try again." (variants for expired: "This payment expired before it was finished. Start again to pay." and cancelled: "This payment was cancelled. Start again to pay.") |
| closed by the buyer | "Payment not finished" | "Payment not finished. You can try again when you're ready." |
| error | "The payment couldn't start" (red) | the refusal text from `paymentError()`, for example "This vehicle is already reserved." |

**Phone sheet**, a bottom sheet:
- Title "Add your mobile number".
- Body "Add your mobile number to pay. Our payment partner, Cashfree, needs it for the payment."
- Field "Mobile number" with a fixed "+91" prefix, placeholder "98765 43210", numeric keyboard, `textContentType="telephoneNumber"`, prefilled from the profile.
- Local check: "Enter a 10-digit Indian mobile number."
- Buttons: `outline` "Not now" and `primary` "Continue to payment" (spinner while the API answers; the sheet stays open).
- The API saves the number to the profile on success.

**Payment status screen** (the web `/payment/return`; in the app it is reached after a pending result or from a notification):
- Eyebrow with the purpose ("H2M Car History" / "Reservation" / "Purchase" / "Dealer plan"), then the car title or "{name} plan".
- States: "Checking your payment…" (spinner) → "Paid ₹2,299" + purpose line, or "Confirming your payment" + `outline` "Check again", or "Payment refunded", or "The payment didn't go through".
- Links: Reservation/Purchase → "Back to the car" + "Your payments". Car History → "View report" + "Back to the car". Plan → "Go to your plan".

<img src="screens/web-16-payment-return.jpg" width="220" alt="Payment status: Paid ₹2,299">

**Motion:**
- The pay button never moves while paying; its label cross-fades in 160 ms.
- The result sheet uses the 01 D4a sheet motion (280 ms ease-apple).
- A paid result gets one light success haptic (`Haptics.notificationAsync(Success)`). Failures get none.

### D14 · Reserve card (car screen)

<img src="screens/web-12-reserve-card.jpg" width="220" alt="Reserve card: ₹2,000 refundable token + ₹299 Car History">

**Where:** in the price/dealer card, above "Request full purchase". It replaces today's "Reserve ₹1,000" (`VechicleDetails.tsx:941–950`) whenever `features.reservation` is on.

**Shows when:** reservations are on, the viewer may buy this car (not its dealer, not another dealer, not an admin), the car is live and the viewer has no reservation on it. Signed-out viewers see it and are sent to sign-in.

**Anatomy:**
- Container: `primary-soft` card (`#ECF2FD` at 60 %), 1 dp cobalt at 20 %, radius 16, padding 14.
- Calendar-check icon + "Reserve this car" ("Reserve this bike").
- Line 1: green shield icon, "₹2,000 refundable token, credited to the price".
- Line 2: cobalt file-clock icon, "₹299 H2M Car History, yours to keep". Dropped when the buyer already owns the report or the setting excludes it; the button then reads "Reserve for ₹2,000".
- `primary` full-width "Reserve for ₹2,299". Busy labels as in D13.
- Small print, muted 12 sp: "The car is held for you for 72 hours. Cancel any time before then and the token comes back to your payment method."

**Blocked** (button disabled, small print replaced):

| Case | Small print |
|---|---|
| Sold | "This car has been sold, so it can't be reserved." |
| Held for someone else | "This car is held for another buyer right now." |
| Other | "This car can't be reserved right now." |

**On paid:** toast "Reserved for you" / "The car is held for you until {date, time}." If the RC-transfer box (01 D6) is ticked, add " Hand2Mart will handle the RC transfer; follow each step under Profile → Requests." Then reload the reservation, the report access and the car.

### D15 · Reserved state and cancel

<img src="screens/web-15-reserved.jpg" width="220" alt="Reserved for you until … with View vehicle history and Cancel reservation">

This replaces the Reserve card while the reservation is active (`GET /api/payments/reservations/current?vehicle_id=`):
- **Success box:** `#EBFAF0` fill, 1 dp green at 25 %, radius 16. Check-circle icon, then "Reserved for you until {18 Dec, 12:59 am}" (green 600) and "Your ₹2,000 token is credited to the price. Cancel before then and it comes back to your payment method."
- **Buttons:** `outline` "View vehicle history" (file-clock icon) → D16 report, and `danger-outline` "Cancel reservation".
- **Confirm sheet:** "Cancel this reservation?" / "The car is released for other buyers. Your ₹2,000 token comes back to your payment method." / `outline` "Keep it" + filled `danger` "Cancel reservation" (spinner; the sheet stays open until the API answers).
- **After cancel:** toast "Reservation cancelled" / "₹2,000 is on its way back to your payment method." Error: "Could not cancel" / "The reservation could not be cancelled. Please try again."
- **Expiry:** at the expiry time + 1 s the box disappears by itself (timer), and the Reserve card returns if the car is free.
- **Bookings tab:** the booking also appears in Bookings → Bookings. Its card reads "Paid online · refundable token". Change today's wallet wording ("₹1,000 from your Hand2Mart wallet") for these bookings; 04 B2 (bookings marked as paid online) covers telling the two kinds apart.

### D16 · H2M Car History: pay and read the report

<img src="screens/web-13-car-history-pay.jpg" width="220" alt="Car History sheet with ₹299 price line"> <img src="screens/web-17-history-report.jpg" width="220" alt="H2M Car History report">

**Sheet (01 D4a), while payments are on:**
- A price line above the acknowledgement: "**₹299** · paid once, yours to keep".
- "Continue to payment" first records the choice (`history-requests` `pay`), then runs D13 with `purpose: car_history`.
- Paid: "Paid. Your report is ready." + `outline` "Done" + `primary` "View report".
- Pending: the pending text + "Check payment status". Refunded: the refunded text + "Done".
- While payments are off, the 11 Dec "request saved" state stays as it is.

**The registration card row** (01 D4) reads "View report" once paid and opens the report directly.

**Report screen** (new route, the web's `/vehicles/:id/history`):
- **Header:** "Back to the car", the title "H2M Car History" (display 24 sp), the car name, "Paid on {date}".
- **Pending banner:** if any part is still pending, an amber box with an hourglass icon: "Some parts are still being prepared by our team. Check back soon."
- **Sections:** one white card per section (radius 20) with its title and a badge: `READY` (green) or `BEING PREPARED BY OUR TEAM` (amber). Label/value rows sit in two columns with hairlines between.
  - Empty section: "Nothing on record." (ready) or "Being prepared by our team." (pending).
  - Section keys from the API: `registration`, `insurance`, `loan_challans`, `service_condition`, `documents`. An "Inspection report" value can be a link; open it with `ChatDocument` or the browser.
- **Footer:** "Built from official records and what the dealer declared. Records can be wrong or out of date; the dealer re-checks challans and insurance on the day of sale."
- **Locked** (402 `history_locked`):
  - "Unlock this car's history" + the four items + `primary` "Pay ₹299" + "Paid once, yours to keep."
  - Payments off: "Payments aren't open yet. Ask for the report from the car page and we'll let you know when you can unlock it."
- **Other states:** loading shows 3 skeleton cards. 404 shows "This car isn't listed any more." + "Browse vehicles". An error shows "The vehicle history could not be loaded." + "Try again".

### D17 · Pay to complete the purchase (behind a switch)

This only shows when `features.purchase` is on. It is **off by default** and waits on an owner decision (04 §8).
- On an **approved** purchase request, the request card's subtext becomes "Pay below to complete the purchase; the dealer arranges the paperwork."
- `primary` "Pay to complete the purchase" runs D13 with `purpose: purchase`.
- Paid: toast "Paid" / "{dealer} will hand over the car.", then a green status line "Paid. {dealer} will hand over the car." The cancel action is hidden.
- High-value note (design copy, new): under the button for amounts above ₹1,00,000, add the muted line "For amounts above ₹1 lakh, pay by net banking or card." UPI is refused above its limit (payments plan, decision 1).

### D18 · Payments (buyer and dealer)

<img src="screens/web-18-profile-payments.jpg" width="220" alt="Profile Payments: orders and refunds">

- **Where:** a new **Payments** row in Profile ("Your payments and refunds"), shown only while payments are on for the account. The notification link `/profile?tab=payments` opens it.
- **Each order is a card:**
  - purpose eyebrow ("RESERVATION");
  - title (the car, or "{plan} plan");
  - "{date} · {method}" ("15 Dec 2026 · UPI");
  - amount, right-aligned, with a status badge: Started / Awaiting payment / Paid / Failed / Expired / Cancelled / Partly refunded / Refunded;
  - "View report" when the order bought a report.
- **Refund rows** inside the card:
  - a return-arrow icon, "Refund of ₹2,000 to your payment method" (or "by bank transfer");
  - "{date} · {reason}" in words, from the web's `refundReasonLabel`: "You cancelled", "The reservation ended", "The car was sold to another buyer", "The dealer released the car", and so on;
  - its own badge: Pending / Processing / Refunded / Failed / Cancelled.
- **Other states:**
  - empty: "No payments yet" / "Payments for vehicle history reports, reservations and plans show here.";
  - error: "Your payments could not be loaded." + "Try again";
  - stale: "… Showing the last list loaded.";
  - pull to refresh.

### D19 · Dealer plan

<img src="screens/web-19-dealer-plan.jpg" width="220" alt="Dealer plan: Partner active, plan cards">

- **Where:** a **Plan** row in the dealer's Profile, and the destination of `/dealer-dashboard?tab=plan` links. Shown only while payments are on and the account is a dealer.
- **Current card:** rupee icon tile, eyebrow "YOUR PLAN", plan name (display 26 sp). Status line:
  - "Active until 14 Jan 2027."
  - "Granted by Hand2Mart until …."
  - "Free, with the success fee on each sale."
- **"Plans" list:** one card per plan, from `GET /api/plans` (seeded Listed ₹0, Partner ₹1,499 a month, Pro ₹3,999 a month; admin-editable, prices pending the owner):
  - name, `MOST POPULAR` (soft cobalt) and `YOUR PLAN` (soft green) badges;
  - tagline;
  - price ("₹1,499 a month" / "Free");
  - ticked feature list (green ✓);
  - a button: `primary` "Subscribe" or "Renew" when the plan is highlighted, otherwise `outline`. Free plans have no button.
- **While plan payments are off:** the buttons are disabled with "Plan payments aren't open yet."
- **Footer:** "All plans are plus the success fee on each sale."
- **Paid:** toast "You're on {name}" / "Your plan runs until {date}."
- **"Earlier plans":** one row per past plan, "start – end · Paid/Granted" with a status badge.

### D20 · Announcement banner (in-app)

<img src="screens/web-22-announcement-banner.jpg" width="220" alt="Festive announcement card">

Admins publish announcements on the web. The app should show the same ones (`GET /api/announcements/active`, at most 3, newest first, already filtered by audience).

**Layouts:**
- **`card`:** a centred modal on a blurred scrim. Max width 420 dp, radius 24.
  - Hero: 136 dp tall (184 dp with an image). The theme gradient, a faint road line, and either the emoji in a 78 dp glass tile or the image (cover, bottom gradient).
  - A 3 dp accent seam, the "2 HAND2MART" eyebrow, the title (21 sp, 650), the body (14.5 sp; scrolls past 38 % of the screen height).
  - The CTA: 46 dp tall, radius 14, theme fill.
  - "Maybe later" as a text button. Close ✕ is labelled "Close announcement".
- **`banner`:** a non-modal bar pinned under the header, width up to 760 dp, radius 18. It holds a 46 dp tile, the title and body on 1 line each (2 lines on narrow phones), a small CTA and a close button. Screen readers hear it politely: "Announcement: {title}. {body}".

**Themes** (background / text / accent; hero gradient):

| Theme | Background | Text | Accent | Hero |
|---|---|---|---|---|
| `brand` | `#FFFFFF` | `#0F1729` | `#2463EB` | `#0F1729 → #1B3A8F → #2463EB` |
| `festive` | `#FFF9F2` | `#3A0F2E` | `#E0338A` (fill `#C2410C → #BE185D`) | `#FFB347 → #FF7A3D → #F0437B → #C2309E` |
| `launch` | `#FFFFFF` | `#1E1B4B` | `#6D5AE6` (fill `#4F46E5 → #7C3AED`) | `#1E1B4B → #4338CA → #7C3AED → #A78BFA` |
| `alert` | `#FFFBEB` | `#451A03` | `#D97706` (fill `#B45309`) | `#F59E0B → #FBBF24 → #FDE68A`, dark hero text |
| `success` | `#FFFFFF` | `#052E26` | `#10B981` (fill `#047857 → #065F46`) | `#064E3B → #059669 → #34D399` |
| `midnight` | `#0B1220 → #101B33 → #16244A` | `#F8FAFC` | gold `#E6B450` | radial |
| `custom` | white | auto | admin accent | from the accent |

Admin overrides are `accent`, `background` and `textColor` (hex). If text contrast falls below 4.5 : 1, pick the readable colour automatically (the web's `readableOn`). Port the palette maths from the web's `src/lib/announcements.ts` and draw the gradients with `expo-linear-gradient`.

**Animations** (Reanimated; the admin picks one):

| Animation | Spec |
|---|---|
| `spring` | 680 ms `bezier(.22,1,.36,1)`: opacity 0 → 1, y 12 → −2 → 0, scale .85 → 1.03 → .993 → 1 |
| `slide` | Card: 780 ms, y −80 → 9 → −4 → 1.5 → 0. Banner: from above the top edge, settling y 6 → −2 → 0. |
| `glow` | 600 ms ease-out from scale .965 + blur. A slowly spinning conic ring of the glow colours (6 s per turn) fades in after 100 ms. The aura flares over 1.6 s, then breathes (4.6 s, opacity .42 ↔ .62). |
| `confetti` | Spring entrance plus 16 pieces fanned upward (−165° to −15°, 90–170 dp out). They fall 140–230 dp with ±360° spin, 1.25 s `bezier(.2,.7,.3,1)`, and are removed after 1.5 s. |
| Shared | Badge pop (700 ms `bezier(.34,1.4,.64,1)`, delay 180 ms). Hero sheen at 550 ms. CTA sheen at 1 s. |
| Leaving | 200 ms to opacity 0, y +10, scale .96 (the banner moves up 28 dp) |

**Rules:**
- **Reduced motion:** every animation becomes a 220 ms fade, loops stop, and there is no confetti.
- **Once per announcement:** store `h2m_ann_seen_<id>` (AsyncStorage, preloaded into memory at launch) when it is shown.
- **When to show:** the first one waits 1.2 s after the screen settles and the next 0.6 s after the previous closes. Retry every 1.5 s while another sheet, the gate (01 D5) or the opening animation (01 D1) is on screen. Never show on sign-in, admin or dealer-registration screens. Re-check every 90 s while the app is in the foreground.
- **CTA:** a site path (`/vehicles?type=bike`) or an `https://app.hand2mart.com/...` link opens the matching app screen (04 §4.6). Any other https link opens the in-app browser. With no link, the button reads "Got it" and closes.
- **Haptics:** a light impact when the card lands. None for the banner.

### D21 · Notifications: new kinds, tap to open, and push

<img src="screens/web-20-dealer-notification.jpg" width="220" alt="Dealer notification: New paid reservation"> <img src="screens/web-21-dealer-reservations.jpg" width="220" alt="Dealer reservations: deposit held">

**New notifications from the payments round** (the API decides the text; the app shows it):

| Who | Title (example) | Opens |
|---|---|---|
| Dealer | "New paid reservation": "A buyer paid a ₹2,000 token to reserve {car} until {time}. Hand2Mart holds the token." | Bookings → dealer Reservations |
| Dealer | "Reservation cancelled": "The buyer cancelled the reservation on {car}. Their token is being refunded." | Bookings → dealer Reservations |
| Buyer | "Car reserved" | the car |
| Buyer | "Payment refunded" / "Refund processed" | Payments (D18) |
| Buyer / dealer | "Purchase paid" | the car / dealer purchase requests |
| Dealer | "Plan active": "Thank you. Your Hand2Mart partner plan is active until {date}." | Plan (D19) |
| Everyone | announcements (`type: system`, `data.type: announcement`) | its CTA |

**Changes to the notification list:**
- A tap marks the item read **and opens its target**. Today a tap only marks it read (`Notifications.tsx:194`).
- Each row gets "Open ›" next to the time, as on the web.
- Icons by type: booking → calendar, transaction → rupee, refund → return arrow, system → megaphone.

**Dealer Reservations card** (Bookings → dealer side):
- Badge `BOOK`, the car, and "{buyer} · reserved, deposit held · ₹2,000".
- `soft` "Mark as sold" and `outline` "Release". Ended rows read "refunded".

**Push opt-in** (designed now, built once the API accepts app tokens; see 04 B1):
- A soft pre-prompt card in Notifications: "Turn on notifications" / "Offers and news, even when Hand2Mart isn't open." / `primary` "Turn on". Tapping it triggers the OS permission prompt.
- Never prompt on first launch. Offer it after the first reservation, booking or listing ("Get updates on this booking").
- Results: "Notifications are on", or for a denial "Notifications are blocked" / "To get alerts, allow notifications for Hand2Mart in Settings." with "Open Settings".

---

## 3. Screenshot index (this update)

| File | Shows |
|---|---|
| [web-12-reserve-card.jpg](screens/web-12-reserve-card.jpg) | Reserve card, ₹2,000 + ₹299 |
| [web-13-car-history-pay.jpg](screens/web-13-car-history-pay.jpg) | Car History sheet with the price line |
| [web-14-cashfree-checkout.jpg](screens/web-14-cashfree-checkout.jpg) | Cashfree sandbox checkout (UPI, card, wallets, net banking, pay later, EMI) |
| [web-15-reserved.jpg](screens/web-15-reserved.jpg) | Reserved state with cancel |
| [web-16-payment-return.jpg](screens/web-16-payment-return.jpg) | Payment status: Paid ₹2,299 |
| [web-17-history-report.jpg](screens/web-17-history-report.jpg) | H2M Car History report, ready and pending sections |
| [web-18-profile-payments.jpg](screens/web-18-profile-payments.jpg) | Payments and refunds |
| [web-19-dealer-plan.jpg](screens/web-19-dealer-plan.jpg) | Dealer plan |
| [web-20-dealer-notification.jpg](screens/web-20-dealer-notification.jpg) | Dealer notification "New paid reservation" |
| [web-21-dealer-reservations.jpg](screens/web-21-dealer-reservations.jpg) | Dealer reservations: deposit held, Mark as sold / Release |
| [web-22-announcement-banner.jpg](screens/web-22-announcement-banner.jpg) | Festive announcement card |
