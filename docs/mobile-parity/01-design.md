# 01 · Design document: mobile parity with the web app

**Scope:** brand alignment, the opening animation, the CTA accent system, and the screens and motion the mobile app is missing compared with the live web app.

**Source of truth:** the web app, `Hand2MartIndia/hand2mart-wheels-hub` at `main` / `prod1` `7f31989`. Screenshots are from that build, run locally against the API at `5bb862e` in a 375 × 812 viewport.

**Mobile baseline:** `Hand2Mart/h2m-native` `main` at `2b5871a`.

The technical side (contracts, files, order of work) is in [02-technical.md](02-technical.md). Each design item below has an ID (**D1…D12**) that 02 refers to.

---

## 1. Brand: one look across web and app

### 1.1 What each app uses today

| | Web (live) | Mobile (today) |
|---|---|---|
| Palette | "Road 2" brand: navy ink `#0F1729`, cobalt `#2463EB`, paper `#F7F7F2`. WhatsApp green `#1DAA51` only for contact actions. | Three palettes at once: `Market` forest/lime (`constants/marketplace.ts`, `tailwind.config.js`), an unused-looking indigo/cyan `constants/theme.ts` (still imported by 8 files), and loose `blue-600/700`, `#2563EB` and `#60A5FA` in 12 files. |
| Wordmark | `BrandWordmark`: "Hand" + Road-2 symbol + "Mart" (inline SVG, `src/components/BrandMark.tsx`) | `Hand2MartWordmark`: text-only "2" in `#2456CF` on `#152033` |
| Type | Inter 400–700 (body), Inter Tight 500–700 (display, tracking −0.048em) | System font |
| Buttons | Pills (`rounded-full`) | `rounded-xl` (12 dp) |
| App icon / splash | Brand icons in `public/` (`icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) | **Expo template defaults** (`assets/images/icon.png`, `splash-icon.png`). Splash is white, Android adaptive background `#E6F4FE`. |
| App name | Hand2Mart | `H2M_native` (`app.json`) |

**Decision proposed:** the app adopts the web tokens. One brand in the store listing, the website and WhatsApp builds trust, which is the product's core promise. Forest/lime goes away. `theme.ts` is folded into the new tokens.

### 1.2 Token map

Change the values behind `Market` rather than renaming the keys, so the ~245 existing uses (191 `Market.*` in code, 54 `market-*` classes) keep working. New keys are additions.

| Role | Web token | Hex | Mobile key (keep) → new value |
|---|---|---|---|
| Canvas | `--paper` / `--background` | `#F7F7F2` | `Market.canvas` `#F6F7F3` → `#F7F7F2` |
| Surface | `--card` | `#FFFFFF` | `Market.surface` (no change) |
| Surface 2 (agent bubble, chips) | `--surface-2` | `#F5F5F0` | **new** `Market.surface2` |
| Surface 3 (skeleton base) | `--surface-3` | `#E9EBE5` | **new** `Market.surface3` |
| Ink (text, dark buttons) | `--ink` | `#0F1729` | `Market.ink` `#15271F` → `#0F1729`. `Market.forest` / `Market.hero` → `#0F1729` |
| Muted text | `--muted-foreground` | `#5E6678` | `Market.muted` `#52645B` → `#5E6678` |
| Hairline | `--border` | `#DFE2E7` | `Market.line` `#DCE4DD` → `#DFE2E7` |
| Primary (cobalt) | `--primary` | `#2463EB` | `Market.green` `#235943` → `#2463EB`, plus **new** alias `Market.primary` |
| Primary strong | `--primary-strong` | `#1B48C5` | **new** `Market.primaryStrong` |
| Primary soft (selected, soft button) | `--primary-soft` | `#ECF2FD` | `Market.light` `#EDF3EA` → `#ECF2FD` |
| Accent text on soft | `--accent-foreground` | `#1147BB` | **new** `Market.accentInk` |
| Highlight on dark | `--primary-light` | `#92C2FC` | `Market.lime` `#DFF58C` → `#92C2FC` |
| Contact green | `--wa` / `--wa-strong` | `#1DAA51` / `#168840` | **new** `Market.wa`, `Market.waStrong` |
| Warning / danger | `--warning` / `--danger` | `#DB7706` / `#DC2828` | **new** `Market.warning`, `Market.danger` |

Mirror the same values in `tailwind.config.js` under `market.*`, adding `market-primary`, `market-primary-strong`, `market-wa` and so on. Then replace the loose `blue-*` classes. The files are listed in 02 §5, item G10.

### 1.3 Type

- Load Inter (400/500/600/700) and Inter Tight (600/700) with `expo-font` (`@expo-google-fonts/inter`, `@expo-google-fonts/inter-tight`).
- Hold the native splash until the fonts are ready (§2).
- Display text uses Inter Tight 600–700 with `letterSpacing = −0.048 × fontSize`.
- Body text uses Inter. Keep `maxFontSizeMultiplier` where it is today.

### 1.4 Brand mark

Port `BrandSymbol` / `BrandWordmark` from `src/components/BrandMark.tsx` to `components/ui/Hand2MartWordmark.tsx` using `react-native-svg`. The SVG paths can be copied as they are. Tones:

| Tone | Colour |
|---|---|
| `light` | ink `#0F1729` |
| `dark` | `#F1F4F9`, for use on navy |
| `blue` | `#2463EB` |
| `mono` | single colour |

Export a 1024 px PNG of the symbol for the splash and icons.

---

## 2. Opening animation (D1)

<img src="screens/web-01-intro.jpg" width="240" alt="Web intro, frozen at 1.7 s: four triangle panels with Chat., Catalog., Compare., Close. and the Road-2 symbol in the centre">

**Web reference:** `src/components/SiteIntro.tsx` and the `.h2m-intro*` rules in `src/index.css` (lines 1097–1140).
- The screen is split into four triangle panels: navy on top and bottom, cobalt on the sides. Each carries one word: "Chat." / "Catalog." / "Compare." / "Close.".
- A navy 92 px disc holds the Road-2 symbol.
- The panels leave through their own edges.
- It runs on the home page, once per browser session.
- It never runs with reduced motion.
- A tap or key skips it.

### 2.1 Native sequence

A cold start runs two steps:
1. **OS splash.** It is static and drawn by the OS: background `#0F1729` (light and dark mode alike), with the navy disc + symbol PNG at 92 dp (`expo-splash-screen` `imageWidth: 92`).
2. **`OpeningIntro`.** A Reanimated overlay above the whole `Stack` in `app/_layout.tsx`. Its first frame matches the splash pixel for pixel, so the handover is invisible.

| t (ms) | Element | Motion | Easing |
|---|---|---|---|
| 0 | Splash hides (`SplashScreen.hideAsync()`) once fonts are loaded and the overlay has laid out | none | none |
| 0 → 300 | Left and right cobalt panels | slide in from their edges (translateX ±100% → 0). On the web they are already on screen; native adds this so the step from the all-navy splash isn't a jump. | `bezier(.22,1,.36,1)` |
| 300 / 550 / 800 / 1050 | Words "Chat." (top), "Catalog." (right), "Compare." (bottom), "Close." (left) | opacity 0 → 1, 40 dp travel from their own edge, 900 ms each | `bezier(.22,1,.36,1)` |
| 2250 → 2700 | Centre disc | scale 1 → 0, opacity 1 → 0 | `bezier(.22,1,.36,1)` |
| 2500 / 2590 / 2680 / 2770 | Top, right, bottom, left panels | translate out to their own edge, 1400 ms each | `bezier(.7,0,.2,1)` |
| ≈ 4170 | Overlay unmounts, Home is interactive underneath | none | none |

Details:
- **Words:** Inter Tight 600, `#F1F4F9`, size `clamp(30, 5.6vw, 84)` dp, tracking −0.05 em. On phones the side words run along the edge, rotated −90° on the left and +90° on the right, as the web's `max-width: 767px` rule does.
- **Panels:** draw them with `react-native-svg` `<Polygon>`, because React Native has no `clip-path`. The points are the web's `polygon(...)` values, scaled to the window.
- **Skip:** any tap before 2400 ms jumps to the exit, with the panels leaving in 700 ms. After 2400 ms a tap does nothing, as on the web.
- **When it runs:** once per cold start, the native version of "once per session". It does not run when the app is opened by a deep link or notification (`Linking.getInitialURL()` non-null); the app goes straight to the target.
- **Reduced motion:** if `AccessibilityInfo.isReduceMotionEnabled()` is on, there is no overlay. The splash hides straight to Home.
- **Haptics:** none. The intro is silent.
- **Performance:** animate only `transform` and `opacity`, with every value a Reanimated shared value on the UI thread. Mount the panels with `pointerEvents="box-only"` so taps reach the skip handler and nothing else.

### 2.2 First screen after the intro

The web hero rises in with `.hero-rise` (1.05 s). On mobile, wrap the Home hero block in the existing `FadeInSlide` (`components/motion/MotionPrimitives.tsx`) with `duration={520}` and `offsetY={24}`. Stagger the next sections 60 ms apart, as the web workspace does. Nothing new is needed.

### 2.3 App icon and splash assets (D1a)

| `app.json` key | Today | Proposed |
|---|---|---|
| `expo.icon` | Expo template | 1024 px Road-2 tile (from web `public/icon-512.png`, re-exported at 1024) |
| `android.adaptiveIcon.backgroundColor` | `#E6F4FE` | `#0F1729` |
| `android.adaptiveIcon.foregroundImage` / `monochromeImage` | template | symbol on transparent / mono symbol |
| `expo-splash-screen` | `splash-icon.png`, white / black | symbol disc PNG, `backgroundColor` `#0F1729`, `dark.backgroundColor` `#0F1729`, `imageWidth` 92 |
| `web.favicon` | template | web `public/favicon.ico` |
| `expo.name` | `H2M_native` | `Hand2Mart`. The `slug` and Android `package` stay as they are: changing the package creates a new store app. That is an owner decision; see 02 §8. |

---

## 3. CTA accent system (D2)

### 3.1 Variants

These mirror `src/components/ui/button.tsx` on the web. Every button is a pill.

| Variant | Use | Fill | Text | Extra | Where on the web |
|---|---|---|---|---|---|
| **`glow`** (new) | The **single** most important action on a screen, and every "ask the AI" action | `expo-linear-gradient` 180°, `#2463EB` → `#1B48C5` | white, 600 | 1 dp inner top highlight `rgba(255,255,255,.24)`. Shadow (RN `boxShadow`, New Architecture): `0 0 0 1px rgba(36,99,235,.22), 0 10px 28px -10px rgba(36,99,235,.62)`. AI actions lead with the `sparkles` icon. | Hero search submit, car page "Ask about this car", first chat turn action, QuickStart search, "Share invite", "Mark sold" confirm, dealer sign-up submit |
| `primary` | Default confirm (I agree, Agree and continue, Join the waitlist, Share RC) | `#2463EB`, pressed `#1B48C5` | white | none | Policy gate, RC terms, Car History, closed launch |
| `wa` (new) | Contact a person: Connect to dealer, Open chat with *dealer*, Share on WhatsApp, Ask the buyer agent | `#1DAA51`, pressed `#168840` | white, **bold, ≥ 16 sp** | White on `#1DAA51` is 3.03 : 1, which passes WCAG only for large bold text. At `size="sm"` use the `#168840` fill (4.54 : 1). | Hero "Ask the buyer agent", chat "Connect to dealer", WhatsApp CTAs |
| `outline` (was `secondary`) | Second choice beside a primary (Decline, Not now, Talk to the dealer, Upload RC) | `#FFFFFF`, 1 dp `#DFE2E7` | ink `#0F1729` | none | Everywhere |
| `soft` (new) | Low-emphasis positive (Book ₹1,000 when deposits are on, filters) | `#ECF2FD` | `#1147BB` (7.07 : 1) | none | "Book ₹1,000" |
| `ghost` | Tertiary text action | transparent | `#2463EB` | none | "Sign out", "Read the full terms" |
| `dark` | Neutral strong (header "+", camera) | `#0F1729` | white | none | Chat header "+" |
| `danger` | Irreversible (Cancel request, Delete) | `#DC2828` | white | none | Cancel and refund |

Sizes:

| Size | Min height | Horizontal padding | Text |
|---|---|---|---|
| `sm` | 44 dp (touch minimum) | 16 | 13 |
| `md` | 48 dp | 20 | 15 |
| `lg` | 52 dp | 24 | 16 |

Rules:
- **Press:** keep the existing `ScalePressable` spring, at 0.97 (the web is 0.985 on hover devices; a touch press needs more feedback).
- **Disabled:** 0.5 opacity on the whole pill. The glow shadow is dropped.
- **One glow per screen.** If two actions compete, the second becomes `outline`.
- **Green means a human.** It is used only when the action contacts a person (dealer or WhatsApp). The AI is always cobalt + sparkles.
- **Red only for loss:** cancel, delete, refund.

### 3.2 Where the accent changes (CTA inventory)

Today, the left column is mobile `main`; the right column is what to ship.

| Screen | Action | Mobile today | Ship |
|---|---|---|---|
| Home hero | Browse cars | `MarketAction tone="lime"` (`index.tsx:189`) | `outline` "Browse every car" |
| Home hero | Talk to the agent | none | `wa` "Ask the buyer agent" → Assistant (web hero) |
| Home search | Submit | dark | `glow` |
| Car detail, sticky bar | Ask about this car | buried mid-page as `secondary` "Ask the assistant about this vehicle" (`VechicleDetails.tsx:895`) | **`glow` "Ask about this car"** with sparkles, in the bar |
| Car detail, sticky bar | Seller / Dealer | `secondary` "Message seller" | `outline` "Dealer" (store icon) |
| Car detail, sticky bar | Place order | `dark` "Place order" | Leaves the bar. `outline` "Request full purchase" moves to the price/dealer card, as on the web (`web-07`). |
| Car detail | View vehicle history | none | `outline` inside the Vehicle history row (D4) |
| Car detail | Reserve ₹1,000 (deposits `live`/`demo` only) | `secondary` | `soft` "Book ₹1,000" |
| Assistant | Turn actions | all `secondary` | First action `glow` (or `wa` when it is `connect_dealer`), the rest `outline` |
| Assistant | Suggestions | `ghost` buttons | Chips: `surface2` fill, 1 dp line, 13 sp, horizontal scroll (web `SuggestionTray`) |
| Dealer direct chat | Share RC / Upload / Not now | none | `primary` / `outline` / `ghost` (D8) |
| Policy gate | Agree and continue / Sign out | none | `primary` (disabled until ticked) / `ghost` (D5) |
| RC terms | I agree / Decline | none | `primary` / `outline` (D6) |
| Car History | Continue to payment / Not now | none | `primary` (disabled until acknowledged) / `outline` |
| Sell (non-dealer) | Join the waitlist for a closed launch | none (Sell is open to all) | `primary` (D3) |
| Referrals | Share invite / Share on WhatsApp | `secondary` | `glow` / `wa` |
| Mark sold confirm | Confirm | `primary` (forest) | `glow` |
| Dealer sign-up | Create account | `primary` (forest) | `glow` |
| Tab bar | Selected tab | forest-filled indicator (`_layout.tsx:251`) | `#0F1729` indicator with a white icon. The label is ink 800. |
| Drawer | Selected item | `Market.light` | `#ECF2FD` background, `#1B48C5` label and icon |
| Header (wide web) | Sell a vehicle | forest pill with lime "+" | Dealers: `dark` "Sell a car". Everyone else: `ghost` "Join the waitlist". |

### 3.3 Chat surfaces

| Element | Spec (from the web chat, `web-09`, `web-11`) |
|---|---|
| User bubble | Gradient `#2463EB` → `#1B48C5`, white text, radius 20, max width 85%. Mobile today uses `bg-blue-700` (`Assistant.tsx:219`, `Messages.tsx:206`). |
| Agent bubble | `#F5F5F0` fill, ink text, radius 20. Above it, an "agent" label: a 20 dp cobalt-gradient disc with a white sparkle and a cobalt glow, then **"Hand2Mart agent"** in `#1B48C5` 13 sp 600. |
| Counterparty bubble (direct chat) | White, 1 dp `#DFE2E7`. Label "Buyer · *name*" or "Dealer · *name*" with a green store icon for dealers. |
| Typing | Three 6 dp dots, `typing` keyframe 1.1 s (opacity .3 ↔ 1, 2 dp lift), delays 0 / 150 / 300 ms |
| Bubble entrance | `bubble` keyframe: opacity .4 → 1, translateY 8 → 0, scale .97 → 1, 280 ms `bezier(.22,1,.36,1)` |
| Feedback | Thumbs up / down under agent replies, 20 dp icons, `#5E6678`. The chosen one turns cobalt. |
| Do not use | Web `.chat-bubble-out` `#D9FDD3`. It is the WhatsApp demo device only. |

---

## 4. Missing screens and components

Each item gives what it is for, its anatomy and states, the copy, and the web reference. Copy is quoted from the live web app; keep it word for word so legal-reviewed wording stays identical.

### D3 · Closed-launch Sell and waitlist

<img src="screens/web-10-closed-launch-sell.jpg" width="240" alt="Web closed-launch sell page">

- **Who sees it:** any signed-in account that is not a dealer or admin (`canSell` is false), on the Sell tab. Dealers keep today's sell wizard.
- **Anatomy:**
  1. Eyebrow "CLOSED LAUNCH" (cobalt, 12 sp, tracking 0.2 em).
  2. Display title "Selling opens soon".
  3. Body copy (from `ClosedLaunchSell.tsx`).
  4. `primary` "Join the waitlist for a closed launch".
  5. Link line "Run a dealership? **Talk to us about becoming a partner dealer**", which opens the contact form with `topic=dealer_partnership` (D10).
  6. A "Describe the car you want" search box with a `primary` "Search" that opens Cars with the query.
- **States:**

  | State | What shows |
  |---|---|
  | Loading | `GET /api/waitlist/me`: button skeleton |
  | Not on the list | The button |
  | Joined | Green check + "You're on the waitlist. We'll email {email} when selling opens." |
  | Error `no_email` | Inline text |
  | Support session (`impersonation_forbidden`) | Amber note |

- **Tab label:** "Sell" for dealers. For everyone else the tab stays "Sell" (so the tab bar doesn't move), but the screen is this one. The drawer item reads "Join the waitlist".
- **Signed-out:** today's `AuthPromptCard`, with the subtitle changed to "Partner dealers sign in to list. Everyone else can join the waitlist."

### D4 · Registration & documents card, and Vehicle history row

<img src="screens/web-04-car-registration.jpg" width="240" alt="Registration and documents card"> <img src="screens/web-05-car-history-row.jpg" width="240" alt="Vehicle history row">

This replaces the "Registration & History" block in `VechicleDetails.tsx:551–588`. White card, radius 24, 20 dp padding, file-check icon + "Registration & documents".

- **Badges:**

  | Badge | Style | Condition |
  |---|---|---|
  | `RC VERIFIED` | green soft | `rcStatus === 'verified'` |
  | `RC MISMATCH` | amber | `rcStatus === 'mismatch'` |
  | `RC CHECK PENDING` | neutral | `rcStatus === 'pending'` |
  | `RC ON FILE` | cobalt soft + shield icon | `rcOnFile` |

- **Rows** (label muted, value ink, hairline between): Registration no. (masked), State & RTO, Ownership, Insurance, Accident history, Flood damage, Service history. "None reported" values are green.
- **Vehicle records** (only when `registration.recordsCheck` is not null; labels from the web `src/lib/vehicle-checks.ts`): Loan on the RC, Pending challans, Blacklist, RC status, Insurance on record, Pollution certificate, Fitness. Good values are green and bad ones red. Footnote: "Checked on {date} · {source}".
- **Vehicle history row:** a `surface2` inset box with a history icon, "Vehicle history", the sub-line "RC transfer history, service record and more · paid report", and an `outline` "View vehicle history" that opens D4a. It is hidden for admins, for the listing owner and for a dealer on another dealer's car (`historyCtaFor`). Signed-out users see the button, and it asks them to sign in.
- **Footnote:** "Hand2Mart checked the RC before this listing went live. Ask the dealer for copies once you are connected."

### D4a · H2M Car History sheet

<img src="screens/web-06-car-history-modal.jpg" width="240" alt="Car History modal">

A bottom sheet on mobile, centred on wide web. It slides up 280 ms `bezier(.22,1,.36,1)` with a scrim at 40% ink.

- **Header:** history icon, "H2M Car History", the `PAID REPORT` cobalt-soft badge, the car name, and a close ✕.
- **Body:** "A full history of this car from official records and the dealer's papers. Choose what you want in the report."
- **Four checkboxes**, all ticked by default:
  - RC and ownership transfer history
  - Service record
  - Insurance and claims
  - Challans and loan
- **Acknowledgement**, a circle checkbox, unticked: "I understand this is a paid report. I'll see the price and pay before it's unlocked."
- **Buttons:** `primary` "Continue to payment" (disabled until the acknowledgement is ticked and at least one item is chosen), and `outline` "Not now".
- **Saved state:** "Payments aren't open yet. We've saved your request for {car} and will let you know as soon as you can unlock it." (`historySavedText` in the web `src/lib/car-history.ts`), with a `primary` "Done".
- **Error state:** an inline alert above the buttons.

### D5 · Policy gate and sign-in consent

<img src="screens/web-03-policy-gate.jpg" width="240" alt="Policy gate">

- **Gate:** a blocking modal shown whenever `user.pendingPolicies` is not empty.
  - Shield icon, title "Please review our policies".
  - Body: "To keep using Hand2Mart, read and agree to the {list}. Each opens in a new tab." On mobile, "Each opens in your browser."
  - One row per pending document: link-styled title on the left, "Version 6 Dec 2026" on the right, radius 16, 1 dp line.
  - Checkbox: "I have read and agree to the …".
  - `primary` "Agree and continue" (disabled until ticked), `ghost` "Sign out".
  - Dealers see three rows (Terms, Privacy, Dealer Terms).
  - In a support session it is a non-blocking amber banner instead.
- **Google sign-in:** add the web's checkbox above "Continue with Google" in `AuthPromptCard`: "I agree to the Terms of Service and have read the Privacy Policy." (`src/pages/Auth.tsx`). The button stays disabled until it is ticked.
- **Dealer sign-up:** one checkbox covering Dealer Terms, Terms and Privacy, with the three titles as links. This fixes the broken sign-up (02, G1).

### D6 · RC transfer: opt-in, consent and progress

<img src="screens/web-07-rc-transfer-checkbox.jpg" width="240" alt="RC transfer opt-in"> <img src="screens/web-08-rc-transfer-terms.jpg" width="240" alt="RC transfer terms">

- **Opt-in row**, on the car page under "Request full purchase" and in the purchase confirm dialog:
  - Square checkbox + "Let Hand2Mart handle the RC transfer".
  - Helper: "We collect the documents, file Forms 29 and 30 with the RTO, and move the RC and insurance to your name. RTO fees are charged by the government."
  - Radius 16, 1 dp line.
  - Once agreed, the helper adds "Agreed on {date}".
- **Consent sheet** "RC transfer by Hand2Mart": the summary paragraph and the five bullets (`RC_TERMS_SUMMARY` in the web `src/lib/rc-transfer-terms.ts`; reuse the strings), a "Read the full terms" `ghost` link (opens `/rc-transfer-terms` in the browser), then `primary` "I agree" and `outline` "Decline". Decline unticks the box.
- **Progress card**: on Bookings → Offers (buyer) and on the dealer's purchase-request card.
  - Title "RC transfer" + status badge (Open / On hold / Completed / Cancelled).
  - Animated progress bar (`AnimatedProgressBar`, cobalt fill) and `progressText`: "{done} of {total} steps · Next: {step}", "Done: the car is registered in your name" when complete, or "Stopped" when cancelled.
  - A collapsible "All steps" list: done ✓ green, skipped – muted, pending ○.
  - The RTO application number when present.
- **"Let Hand2Mart handle it":** an `outline` button on an eligible request that has no transfer yet.

### D7 · PDI inspection booking

- **Car page card** "Book an inspection": sub-line "Want a mechanic's view first? An independent inspector can check this car at the showroom before you visit." and an `outline` "Book an inspection".
- **Sheet** "Book an independent inspection": intro line "An inspector checks {car} at the dealer's showroom before you visit and sends you the report. Optional.", then:
  1. Provider list (name, areas, price, "paid to the inspector at the inspection").
  2. Date chips (next 7 days) and time chips ("No free times this week" when empty).
  3. Notes: "Anything to look at closely? (optional)".
  4. A terms checkbox showing the provider's `terms`.
  5. `primary` "Book for ₹{price}" ("Book inspection" until a provider and time are picked). Success: "Inspection requested" + "We'll confirm the inspector and tell you here and by notification. The dealer has been told to keep the car at the showroom."
- **Open booking:** replaces the card, with a status badge (Requested / Confirmed / Completed / Cancelled / No-show), date and time, provider, a "View report" link when `reportUrl` is set, and an `outline` "Cancel" while it is open.
- **No provider:** "No inspector is available for this car yet. Ask the dealer about an inspection in chat."
- **Deep link:** `?inspect=1`, which the engine sends, opens the sheet.

### D8 · Hand2Mart assistant card (dealer's direct chat)

<img src="screens/web-11-dealer-assistant-card.jpg" width="240" alt="Dealer assistant card">

- **Where:** pinned above the composer, only on the **dealer's** copy of a direct chat with a buyer.
- **Anatomy:**
  - Container: primary-soft at 60 % (`#ECF2FD` at .6 on the chat canvas), 1 dp cobalt at 20 % (`rgba(36,99,235,.2)`), radius 16, 12 dp padding.
  - Agent disc + "Hand2Mart assistant" (cobalt 600).
  - Summary "{Buyer} asked about the {documents}."
  - One white row per requested kind (radius 16): document icon + label, then:
    - **Share {kind}**: `primary` small, when the listing has that document on file.
    - **Share a document on file**: menu of the supporting documents.
    - **Upload {kind}**: `outline` small, with an upload icon; opens the picker.
  - `ghost` "Not now", right-aligned. It dismisses the card for this thread.
- **Motion:** the card enters with `FadeInSlide` (offsetY 12) and leaves with a 200 ms fade.
- **Shared document in the thread:** a chip inside the bubble, white on cobalt for outgoing and cobalt-soft on white for incoming, reading "Open RC", "Open insurance" and so on. Opens through the existing `ChatDocument`.

### D9 · Agent chat parity (buyer and dealer Assistant)

<img src="screens/web-09-agent-chat.jpg" width="240" alt="Agent chat">

| Component | Spec |
|---|---|
| Listing cards | Horizontal snap carousel, card 280 dp: photo 16:9, title, price (ink 700), meta line. Top-left chip "Matches" (green, check icon) when `match === 'exact'`, or "Your listing" (ink at 85 %) when `own`. Top-right save heart (not on own cards). `outline` "I'm interested"; a tap opens the car. |
| Quick replies | Chips under the last agent message (max 6) |
| Turn actions | Pills under the reply: `connect_dealer` in `wa` (labels from the engine: "Connect to dealer", "Request RC photo", "Request documents", "Open chat with {dealer}"), `reply` (Confirm / Cancel) in `glow` / `outline` |
| Comparison | "Offer 1 … N" table card. Horizontal scroll, first column sticky, the opinion paragraph underneath. |
| Document request note | Agent card: "Ask {dealer} for the {documents}" + `outline` "Ask" when the state is `offered`; "Asked {dealer} for the {documents}" + `outline` "Open chat" once `sent` (`src/lib/agent-documents.ts`) |
| Car History offer | Cobalt-soft card with the history icon, "H2M Car History" + `outline` "View vehicle history" → D4a with `source: chat` |
| Flag warning | Amber note under a flagged dealer message (`flagWarning`, web `src/lib/chat-mode.ts`). Payment flags: "Never pay a token or advance outside Hand2Mart. Hand2Mart never asks you to pay a dealer directly to hold a car." Phone flag: "A phone number was shared. Keep bookings and payments in Hand2Mart." |
| Ask agent (from a direct chat) | `ghost` "Ask the agent" in the direct chat header |

### D10 · Support contact form

This replaces the `mailto:` button in `Help.tsx:31`.
- **Fields:** Name, Email, Phone (optional), Topic (picker, labels from the web `src/lib/support.ts`: Buying a vehicle, Becoming a partner dealer, Help for partner dealers, Account or sign-in, Payments and fees, Report a problem or unsafe behaviour, Feedback, Something else), Message (10–4000 characters, with a counter).
- **Button:** `primary` "Send message".
- **Success:** a green check, "We've got your message", "Your reference is **H2M-XXXXXX**", "We reply within one working day." and `outline` "Send another message".
- **Errors:** field-level for `invalid_field`. A banner for `rate_limited`: "Too many messages. Please try again in a few minutes."

### D11 · Small fixes bundled with the restyle

| Item | Fix |
|---|---|
| Help links | They point at staging (`https://hand2mart.me/terms`, `/privacy`, `Help.tsx:32–33`). Use the production host `https://app.hand2mart.com`, read from one constant. |
| Loading screens | `LoadingScreen` uses `#0F172A` / `#60A5FA` spinners. Use the brand disc with a 1.6 s `shimmer` sweep, or a cobalt `ActivityIndicator`. |
| Inspection score bars | `#2563EB` / `#059669` / `#0F172A` (`VechicleDetails.tsx:527–543`) become cobalt / wa / ink tokens |

### D12 · Motion tokens

These map the web tokens (`tailwind.config.ts`, `src/index.css`) to Reanimated. Put them in `constants/motion.ts`.

| Token | Web | Reanimated |
|---|---|---|
| fast / base / slow / reveal | 160 / 280 / 520 / 900 ms | same numbers |
| `ease-apple` | `cubic-bezier(.22,1,.36,1)` | `Easing.bezier(.22,1,.36,1)` |
| `ease-spring` | `cubic-bezier(.34,1.32,.58,1)` | `Easing.bezier(.34,1.32,.58,1)`, or `withSpring({damping:18, stiffness:260})` (already `SPRING_CONFIG`) |
| `ease-soft` | `cubic-bezier(.65,0,.35,1)` | `Easing.bezier(.65,0,.35,1)` |
| Page enter | `h2m-enter` .45 s (opacity 0 → 1, 12 px rise) | `FadeInSlide` `duration={450}` `offsetY={12}` on each screen's root |
| Bubble | `bubble` .28 s | opacity .4 → 1, translateY 8 → 0, scale .97 → 1, 280 ms ease-apple |
| Live dot | `pulse-dot` 2 s | existing `PulseBeacon` (set duration 2000) |
| Skeleton | `shimmer` 1.6 s sheen over `surface3` | `ShimmerBlock`: switch from opacity pulse to a translating `LinearGradient` sheen |
| Typing | `typing` 1.1 s | three dots, `withRepeat`, delays 0 / 150 / 300 ms |

Every animation passes `reduceMotion: ReduceMotion.System`. `AnimatedSegmentedControl` already does.

---

## 5. Accessibility checks for the new palette

Contrast is computed with WCAG 2.1 relative luminance.

| Pair | Ratio | Verdict |
|---|---|---|
| white on cobalt `#2463EB` | 5.17 | AA |
| white on `#1B48C5` (glow bottom) | 7.55 | AAA |
| white on green `#1DAA51` | 3.03 | **Large bold only.** Use `#168840` (4.54) at small sizes. |
| `#1147BB` on `#ECF2FD` (soft) | 7.07 | AAA |
| ink `#0F1729` on paper `#F7F7F2` | 16.63 | AAA |
| muted `#5E6678` on paper | 5.36 | AA |

Other rules:
- Touch targets stay at least 44 dp.
- Every new icon-only control gets an `accessibilityLabel`.
- Sheets trap focus and close on the hardware back button.
- The policy gate does not close on back. It offers "Sign out" instead.

## 6. Screenshot index

All screenshots are from the web app at a 375 × 812 viewport, local build of `main`, local data.

| File | Shows |
|---|---|
| [web-01-intro.jpg](screens/web-01-intro.jpg) | Intro frozen at 1.7 s |
| [web-02-home.jpg](screens/web-02-home.jpg) | Home hero: `wa` + `outline` CTAs, cobalt eyebrow |
| [web-03-policy-gate.jpg](screens/web-03-policy-gate.jpg) | Policy gate (buyer) |
| [web-04-car-registration.jpg](screens/web-04-car-registration.jpg) | Registration & documents card, `glow` sticky CTA |
| [web-05-car-history-row.jpg](screens/web-05-car-history-row.jpg) | Vehicle history row, dealer offers |
| [web-06-car-history-modal.jpg](screens/web-06-car-history-modal.jpg) | H2M Car History |
| [web-07-rc-transfer-checkbox.jpg](screens/web-07-rc-transfer-checkbox.jpg) | RC transfer opt-in under "Request full purchase" |
| [web-08-rc-transfer-terms.jpg](screens/web-08-rc-transfer-terms.jpg) | RC transfer consent |
| [web-09-agent-chat.jpg](screens/web-09-agent-chat.jpg) | Agent chat: label, bubbles, `wa` turn action, chips |
| [web-10-closed-launch-sell.jpg](screens/web-10-closed-launch-sell.jpg) | Closed-launch Sell |
| [web-11-dealer-assistant-card.jpg](screens/web-11-dealer-assistant-card.jpg) | Dealer assistant card with Share / Upload |
