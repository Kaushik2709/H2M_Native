# 05 · Video production plan (mobile first)

This is a brief for six short videos, mostly recorded in the **mobile app**, with the web app where it helps:
- **V1–V5:** five feature walkthroughs, one per flow the owner listed.
- **V6:** one launch / overview film.

Each video says what it shows, which app features must exist first, how to set up the data, a shot list with timings, captions and voice-over, and how to deliver it.

The feature IDs refer to [02-technical.md](02-technical.md) (G1–G13) and [04-update-technical.md](04-update-technical.md) (G14–G23, E1, B1). Screens refer to [01-design.md](01-design.md) and [03-update-design.md](03-update-design.md).

---

## 1. The six videos

| # | Video | Main platform | Length (master) | Formats |
|---|---|---|---|---|
| V1 | Sign in and sign up: buyers and dealers | Mobile, with a short web insert | 60 s | 9:16, 16:9 |
| V2 | See a car's RC details and book it (test drive or reservation) | Mobile | 75 s | 9:16, 16:9 |
| V3 | Buy directly through Hand2Mart: mobile first, web parity | Mobile, then web | 90 s | 9:16, 16:9 |
| V4 | Dealers: list a car by chat or by form | Mobile | 90 s | 9:16, 16:9 |
| V5 | Dealers: booking alerts and the AI assistant in buyer chats | Mobile (two phones) | 90 s | 9:16, 16:9 |
| V6 | Launch film: what Hand2Mart is, what is built, why it can be trusted | Web + mobile | 2:00–2:30, plus a 45 s cut | 16:9 master, 9:16 and 1:1 cuts |

**Format choices:**
- 9:16 (1080 × 1920) is for Instagram Reels, YouTube Shorts and WhatsApp status.
- 16:9 (1920 × 1080) is for YouTube, the website and decks: the phone recording sits in a frame on a brand background, with captions beside it.

---

## 2. When each video can be recorded: the parity gate

The owner wants the purchase flow shown mostly in the mobile app, with the app at par with the web app. Today it isn't (02 §5, 04 §4.1).

So each video is recorded only once its features exist in the app. The steps are the build order in [04 §5](04-update-technical.md#5-updated-order-of-work).

| Video | Needs in the app | Ready today in the app | Earliest recording |
|---|---|---|---|
| V1 | G1 (dealer sign-up is broken today), G2 (consent), G3 (closed-launch Sell), G10 (brand + opening animation) | Google sign-in, dealer login | After step 1, with brand from step 4. A plain-brand cut is possible after step 1. |
| V2 | G4 (RC card), G6 + G17 (vehicle history, paid report), G15 + G16 (checkout, reservation) | Search, car page, test-drive booking | After step 2 |
| V3 | G5 (RC transfer), G15, G16, G19, and G18 (pay in the app) only if the owner turns on purchase payments | Purchase request ("Place order") | After step 2 (variant B); after step 5 (variant A) |
| V4 | G3 (dealer-only Sell), G8 (agent cards and quick replies) | Assistant seller flow, Sell form, trade verification | Now as a draft; final after step 3 |
| V5 | G7 (assistant card), G8, G12, G22 (tap a notification to open it); G23 + B1 for a lock-screen push | Notifications list, dealer Bookings hub | After step 3 (in-app alerts); push shot after step 5 |
| V6 | Footage from V1–V5 | — | Last |

**Rules:**
- **Don't fake parity.** If a flow isn't in the app yet, either wait, or record it on the web and label it "On the web today". Never put web footage inside a phone frame.
- **Payments.** Show payment flows only once `PAYMENTS_ENABLED` is on in production, or add the on-screen line "Payments open soon". Until then, record on the sandbox (§3).
- **Prices.** ₹299 report, ₹2,000 token and 72 h are placeholders pending the owner (04 §7). Keep them out of the voice-over, so videos don't need re-recording when they change. The screen can show them.

---

## 3. Where and how to record

### 3.1 Environment

- **Never record on production with test data.** The production rules are:
  - leave no test or demo rows, because real data is being entered;
  - staging (hand2mart.me) uses the production API.
- **Use a separate demo stack:** API + database + site, with:
  - Cashfree **sandbox** keys, `PAYMENTS_ENABLED=true`, and `PAYMENTS_ALLOWLIST` set to the demo accounts;
  - `VEHICLE_CHECK_PROVIDER=mock`;
  - the engine pointed at it.
- The local stack used for these docs works (04 §6.1). A hosted demo copy is better for a multi-day shoot.
- **App build:** an EAS `preview` build with `EXPO_PUBLIC_NATIVE_API_BASE` pointing at the demo API. Payment flows need the development or preview build with the Cashfree SDK (04 §4.2), not Expo Go.
- **Web:** the same demo stack in Chrome at 1440 × 900, 100 % zoom, a clean profile, no extensions, bookmarks bar hidden.

### 3.2 Demo data (seed once, reuse for every video)

| Item | Spec |
|---|---|
| Buyer | "Ananya" (Google demo account made for filming); no real phone number; the profile photo is a stock image licensed for marketing |
| Dealers | Two **clearly fictional** dealerships, e.g. "H2M Demo Motors" and "Eastside Demo Cars" (don't reuse real business names); trade-verified; Partner plan for one |
| Listings | 6–8 cars and 2 bikes with photos **Hand2Mart owns**. Each has a masked RC (e.g. `WB 02 •• ••65`) with `rcStatus: verified`, owners, insurance and service-history flags, `recordsCheck` filled (mock provider) and one inspection provider in Kolkata with slots. |
| History report | One car with every section `ready`, one with an amber "Being prepared by our team" section |
| Chats | A direct chat where the buyer asks "RC aur service record bhej do"; the dealer's listing has an RC and one supporting document on file |
| Announcement | One `brand` theme, `spring` animation, buyers' audience (for V6 B-roll) |
| Admin | One admin account to approve listings off-camera |

### 3.3 Devices and capture

| Target | How |
|---|---|
| Android (main) | A Pixel-class phone (1080 × 2400) or the Android Studio emulator. `adb shell screenrecord --bit-rate 12000000 /sdcard/v1-s1.mp4` (each clip stops at 3 minutes, so record scene by scene). |
| iOS (inserts) | Simulator: `xcrun simctl io booted recordVideo --codec h264 v1-s1.mp4`. Device: QuickTime screen recording on a Mac. |
| Clean status bar, Android | `adb shell settings put global sysui_demo_allowed 1`, then `adb shell am broadcast -a com.android.systemui.demo -e command enter`, `… -e command clock -e hhmm 0941`, `… -e command battery -e level 100 -e plugged false`, `… -e command notifications -e visible false` |
| Clean status bar, iOS Simulator | `xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100` |
| Web | OBS at 1920 × 1080, 60 fps, window capture |
| Settings for every take | Do Not Disturb on, keyboard suggestions off, system font size default, light mode, Wi-Fi stable, Reduce Motion **off** (so the animations show) |
| Two-phone scenes (V5) | Record each phone separately with matching clock overrides; cut between them in the edit |

### 3.4 Look and sound

- **Brand** (01 §1):

  | Role | Value |
  |---|---|
  | Background | navy `#0F1729` or paper `#F7F7F2` |
  | Accent | cobalt `#2463EB` |
  | Green | `#1DAA51`, only for "talk to a person" moments |
  | Type | Inter / Inter Tight |

- **Open** every video with the opening animation sting (01 D1), cut to 2.5 s.
- **Close** with the end card: Road-2 wordmark, "app.hand2mart.com", and store badges once the apps are live.
- **Captions:** burned in, white Inter 600 on a navy pill (radius 16), 44 px on a 1080-wide frame, max 2 lines, plus an `.srt` file. Every spoken line is also on screen, because most social viewers watch muted.
- **Touch indicator:** a cobalt ring (40 px) that fades in 300 ms on each tap. Show taps for the first video, then only at key moments.
- **Motion in edit:** zoom-ins up to 1.3× using ease `cubic-bezier(.22,1,.36,1)`, cuts or 280 ms dissolves, no flashy transitions.
- **Voice-over:** one calm Indian-English voice. Hindi and Bengali subtitle files are an optional later pass (the agent already answers in both).
- **Music:** licensed royalty-free only, ducked −18 dB under voice. Mix to about −14 LUFS integrated.
- **Export:** H.264 MP4, 30 fps (feature videos) or 30/60 fps (launch), 12–16 Mbps, AAC 48 kHz.
- **File names:** `H2M_V2_RC-and-Book_9x16_v01.mp4`.

### 3.5 Privacy and claims (check before publishing)

- **No real people's data:**
  - demo accounts only;
  - registration numbers stay masked, as the app shows them;
  - blur emails and phone numbers, including the number Cashfree's checkout shows at the top;
  - no real dealer names, chats or listings without written consent.
- **Say only what is live on the publish date,** in the app's own words. Use the RC transfer, refund and history wording from the screens: "the token comes back to your payment method", "Hand2Mart checked the RC before this listing went live". Don't add stronger promises such as "guaranteed", "instant refund" or "RC in 7 days". The RC transfer terms still await a lawyer's review.
- **No traction numbers** unless the owner supplies them in writing: the metrics log has none. Use the placeholders in V6.
- **The owner signs off** each final cut, the prices on screen and every claim. A lawyer reviews V3 and V6.

---

## 4. Shot lists

**How to read these tables:**
- **On screen** is what the phone shows.
- **Caption** is the burned-in text.
- **VO** is the voice-over.
- Timings are approximate. Copy in quotes is the app's own wording.

### V1 · Sign in and sign up: buyers and dealers (60 s)

**Goal:** joining takes under a minute. Buyers sign in with Google, partner dealers sign up with their business details, and agreements are recorded.

| Time | On screen | Caption | VO |
|---|---|---|---|
| 0:00–0:03 | Opening animation sting | — | — |
| 0:03–0:08 | Home, then tap Profile | "Sign in with Google" | "Buyers sign in with Google — no new password." |
| 0:08–0:16 | Tick "I agree to the Terms of Service and have read the Privacy Policy." → "Continue with Google" → account chooser (blurred) → back in the app, signed in | "Your agreement is recorded" | "You agree to the terms once, and it's on record." |
| 0:16–0:22 | Returning user with a policy update: the "Please review our policies" sheet → tick → "Agree and continue" | "Policy updates ask once" | — |
| 0:22–0:29 | Buyer taps Sell → "Selling opens soon" → "Join the waitlist for a closed launch" → joined state | "Selling is for partner dealers during our closed launch" | "During our closed launch, partner dealers list the cars. Anyone can join the waitlist." |
| 0:29–0:48 | Sign out → switch to "Dealer" → "Create dealer account" → name, dealership name, city and state, email and password, phone, GSTIN, trade licence, referral code (optional) → one checkbox for Dealer Terms, Terms and Privacy → "Create dealer account" → toast "Dealer account created" → dealer home with the verification status | "Dealers sign up with their business details" | "Dealers sign up with their GSTIN and trade licence, and accept the Dealer Terms in the same step." |
| 0:48–0:55 | Web insert, labelled "Same account on the web": `/auth/dealer` sign-in on app.hand2mart.com | "One account, web and app" | "The same account works on the web." |
| 0:55–1:00 | End card | "app.hand2mart.com" | — |

Needs: **G1, G2, G3**, and G10 for the branded look.

### V2 · See a car's RC details and book it (75 s)

**Goal:** a buyer can check a car's papers before committing, then book a test drive or reserve it in a few taps.

| Time | On screen | Caption | VO |
|---|---|---|---|
| 0:00–0:03 | Sting | — | — |
| 0:03–0:12 | Assistant: type "Petrol SUV under 10 lakh in Kolkata" → listing cards → tap one | "Just say what you need" | "Describe the car you want, in your own words." |
| 0:12–0:26 | Car screen → scroll to "Registration & documents": `RC VERIFIED`, `RC ON FILE`, State & RTO, owners, accident and flood "None reported", the vehicle records rows | "RC checked before the car went live" | "Every listing's RC is checked before it goes live. You see owners, insurance and accident history up front." |
| 0:26–0:40 | "View vehicle history" → H2M Car History sheet → tick the acknowledgement → pay (sandbox) → report: sections marked `READY` | "Full history, on demand" | "Want more? Get the car's full history report, from official records and the dealer's papers." |
| 0:40–0:52 | Back on the car → the "Test Drive" quick action → date and slot → requested | "Book a test drive" | "Book a test drive at a time that suits you." |
| 0:52–1:08 | Or reserve: "Reserve for ₹2,299" → Cashfree checkout (UPI) → "Reserved for you until …" | "Hold the car with a refundable token" | "Or hold the car with a refundable token. If you cancel in time, it comes back to your payment method." |
| 1:08–1:15 | Bookings tab: the test drive and the reservation → end card | — | "Everything you booked, in one place." |

Needs: **G4, G6, G15, G16, G17** (test drive is ready today). If the store-billing decision (04 §8 item 4) keeps the report on the web, record 0:26–0:40 on the web and label it.

### V3 · Buy directly through Hand2Mart (90 s)

**Goal:** the whole purchase happens inside the Hand2Mart app, with the RC transfer handled. Then a short web segment shows parity.

Two script variants, chosen by owner decision 1 (04 §7):
- **A:** the buyer pays the price in the app (`purchase_payments` on).
- **B:** today's model: the buyer pays the dealer directly, and Hand2Mart holds only the token.

| Time | On screen | Caption | VO |
|---|---|---|---|
| 0:00–0:03 | Sting | — | — |
| 0:03–0:12 | The reserved car from V2 → "Request full purchase" | "Ready to buy?" | "Ready to buy? Send the dealer a purchase request from the app." |
| 0:12–0:24 | Tick "Let Hand2Mart handle the RC transfer" → the "RC transfer by Hand2Mart" sheet → "I agree" | "We handle the RC transfer" | "Tick one box and Hand2Mart handles the RC transfer paperwork with the RTO." |
| 0:24–0:30 | "Waiting for Dealer Approval" | — | — |
| 0:30–0:36 | Cut to the dealer phone: Offers → Approve | "The dealer approves" | "The dealer approves in their app." |
| 0:36–0:52 | **A:** "Pay to complete the purchase" → net banking (sandbox) → "Paid. {dealer} will hand over the car." **B:** the approved request with the dealer's hold, the token credited to the price, and the handover | **A:** "Pay securely in the app". **B:** "Your token counts towards the price" | **A:** "Pay the balance in the app. Your token is already counted." **B:** "Your token counts towards the price, and the dealer hands over the car." |
| 0:52–1:05 | Bookings → Offers: RC transfer progress, "2 of 10 steps · Next: …" | "Track every RC step" | "Every RC step shows up here, until the car is in your name." |
| 1:05–1:12 | Profile → Payments: the orders, and a refund line in words | "Every payment and refund, in words" | — |
| 1:12–1:25 | Web segment, laptop: the same request and RC transfer card on app.hand2mart.com | "The same on the web" | "Prefer a laptop? The same flow works on the web." |
| 1:25–1:30 | End card | — | — |

Needs: **G5, G15, G16, G19**; variant A also needs **G18**. Variant A needs the owner's decision and a lawyer's review before publishing.

### V4 · Dealers: list a car by chat or by form (90 s)

**Goal:** a partner dealer lists a car in minutes, either by chatting with the agent or with a short form, and Hand2Mart checks it before it goes live.

| Time | On screen | Caption | VO |
|---|---|---|---|
| 0:00–0:03 | Sting | — | — |
| 0:03–0:08 | Dealer opens Assistant → "Help me sell my vehicle" | "List by chat" | "List a car by just chatting." |
| 0:08–0:30 | The agent asks for the car → the dealer types "2021 Creta SX petrol, 32,000 km, ₹11.5 lakh" → the agent confirms specs ("Yes, those specs are correct") → photos → condition ("First owner, no accident") | "The agent fills in the specs" | "The agent recognises the model, fills in the specs, and asks only what it needs." |
| 0:30–0:42 | The agent asks for the RC photo and registration number → upload → "Confirm and publish" → sent for review | "RC checked before it goes live" | "Add the RC, and the listing goes to Hand2Mart for a quick check." |
| 0:42–1:05 | Or the form: Sell tab → Vehicle identity (AI spec auto-fill) → Location & pricing → Photos → Review ("Registration certificate: Attached") → Submit | "Or use the form" | "Prefer a form? Four short steps, with specs filled in for you." |
| 1:05–1:15 | Admin approves (cut, labelled "Hand2Mart review") → the dealer's notification → the listing is live | "Live after review" | "Once the RC matches, the car is live to buyers." |
| 1:15–1:25 | Dealer Profile → Plan: "Partner · Active until …" (only if plans are live) | "Plans for growing dealers" | — |
| 1:25–1:30 | End card: "Partner dealers: talk to us · app.hand2mart.com/contact" | — | — |

Needs: **G3, G8** (draft possible now). Use a trade-verified demo dealer, so the `trade_details_required` gate doesn't interrupt the take.

### V5 · Dealers: booking alerts and the AI assistant in buyer chats (90 s)

**Goal:** dealers hear about each booking at once and act in one tap, and the assistant helps them answer buyers fast and safely.

| Time | On screen | Caption | VO |
|---|---|---|---|
| 0:00–0:03 | Sting | — | — |
| 0:03–0:12 | Buyer phone: reserve (reuse from V2) → cut to the dealer phone: notification **"New paid reservation"** ("A buyer paid a ₹2,000 token to reserve … Hand2Mart holds the token."). Lock-screen push after B1/G23; until then, the bell badge → Notifications | "Instant booking alerts" | "When a buyer reserves, the dealer knows straight away." |
| 0:12–0:24 | Tap the alert → Bookings → Reservations: "reserved, deposit held · ₹2,000" → "Mark as sold" / "Release" | "Hand2Mart holds the token" | "Hand2Mart holds the token, so both sides are protected." |
| 0:24–0:32 | Test drives → a request → Confirm | "Confirm test drives in a tap" | — |
| 0:32–0:58 | Direct chat. The buyer writes "RC aur service record bhej do" → on the dealer phone, the **Hand2Mart assistant** card: "{buyer} asked about the RC and service record." → **Share RC** → **Upload service record** (from the phone) → buyer phone: the "Open RC" chip opens the document | "The assistant spots what buyers ask for" | "The assistant spots document requests, in English, Hindi or Bengali, and the dealer shares the right file in one tap." |
| 0:58–1:10 | The dealer sends a phone number → buyer phone: the amber note "A phone number was shared. Keep bookings and payments in Hand2Mart." | "Safety notes, built in" | "If a chat drifts off the app, both sides get a gentle reminder to stay protected." |
| 1:10–1:22 | A purchase request arrives → the dealer approves → the buyer is notified | "From chat to sale" | "From first message to sale, it all stays in one place." |
| 1:22–1:30 | End card | — | — |

Needs: **G7, G8, G12, G22**; the push shot needs **B1 + G23**. The flag notes appear only for real flags: seed a message containing a phone number from the dealer account.

### V6 · Launch film (2:00–2:30, plus a 45 s cut)

**Goal:** what Hand2Mart is, what is already built, and why buyers and dealers can trust it. The tagline is the product's own: **"Chat. Catalog. Compare. Close."**

| Act | Time | Picture | VO (draft; the owner edits) |
|---|---|---|---|
| 1 Hook | 0:00–0:10 | Opening animation, full length (4.2 s), then the home hero "Find the right car. Just say what you need." | "Buying a used car should feel calm." |
| 2 Problem | 0:10–0:25 | B-roll: a buyer on calls, papers on a table, a cash token changing hands (shot or licensed stock) | "Today it means papers you can't check, history you can't see, and token money with no protection." |
| 3 The product | 0:25–1:15 | Montage on phone and laptop: ask the agent in plain words (V2) → RC verified card → H2M Car History → book an inspection → test drive → "Reserve for …" → "Reserved for you until …" → private chat ("your number is never shared") → RC transfer progress (V3) | "Hand2Mart brings the catalogue, the checks and the deal into one conversation. Every RC is checked before a car goes live. You can see its history, book an inspection or a test drive, and hold it with a refundable token. Chat stays inside Hand2Mart, and we handle the RC transfer." |
| 4 For dealers | 1:15–1:40 | V4 chat listing → V5 alert → assistant card → Share RC | "For dealers, listing takes a chat. Buyers arrive booked and paper-checked, and the assistant helps answer them." |
| 5 What's built | 1:40–2:05 | Title cards over app footage, **only what is live on the publish date**, e.g. "Web app live at app.hand2mart.com" · "Closed launch with partner dealers in [city]" · "RC checks, inspections and Car History" · "Refundable reservations" (only if payments are live) · "[N] partner dealers · [N] cars listed" (**owner fills in, or delete**) | "We're live with our first partner dealers, and we're building city by city." |
| 6 Call to action | 2:05–2:20 | End card: wordmark, "app.hand2mart.com", store badges (when live), "Partner dealers: app.hand2mart.com/contact" | "Find the right car. Just say what you need." |

The 45 s cut uses acts 1, 3 (shortened) and 6, for social media and ads.

---

## 5. Production checklist

| Step | Owner | Done when |
|---|---|---|
| 1. Pick variant A or B for V3 (04 §7, decision 1) and confirm the on-screen prices | Owner | Written yes |
| 2. Build the app features per §2 | Engineering | The relevant step in 04 §5 is shipped to an EAS preview build |
| 3. Seed the demo stack (§3.2) | Engineering | A dry run of each shot list passes without errors |
| 4. Record (§3.3), scene by scene, two takes each | Producer | All clips named `V#-S#-take#` |
| 5. Edit, captions and VO (§3.4) | Editor | First cut of each video |
| 6. Privacy and claims check (§3.5) | Owner, plus a lawyer for V3/V6 | Signed off |
| 7. Export every format (§1) + `.srt` | Editor | Uploaded to the shared drive |
| 8. Publish | Owner | Links logged in the marketing sheet |

**Re-record triggers:**
- prices or hold hours change;
- the brand lands (G10), if V4 was shot before it;
- any UI wording quoted in a caption changes.
