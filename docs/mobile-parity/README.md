# Mobile parity pack

This pack lists everything the Hand2Mart mobile app needs to match the live web app and the API that both apps share, in one place.

| Document | Read it for |
|---|---|
| [01-design.md](01-design.md) | **Design (13 Dec):** brand alignment with the web, the opening animation, the CTA accent system and where each accent goes, and the missing screens and motion (**D1–D12**) |
| [02-technical.md](02-technical.md) | **Technical (13 Dec):** how the web app is built, the API guidelines the app must follow, the gap register (**G1–G13**), the change set, verification and open decisions |
| [03-update-design.md](03-update-design.md) | **Design update (15 Dec):** the payments round on the web: checkout, paid reservations, the Car History report, payments history, dealer plans, the announcement banner and the new notifications (**D13–D21**) |
| [04-update-technical.md](04-update-technical.md) | **Technical update (15 Dec):** what changed in web PR #33/#34 and API PR #31, the new client contracts, the agent contradiction (**E1**), new gaps (**G14–G23**, backend **B1–B3**), checkout on React Native, the store-billing check, and the **current order of work** |
| [05-video-production-plan.md](05-video-production-plan.md) | **Videos:** six mobile-first videos (sign-in, RC and booking, buying, dealer listing, dealer alerts and the AI assistant, launch film), with readiness gates, demo data, shot lists, captions and voice-over, and delivery specs |
| [screens/](screens/) | Reference screenshots of the web app at phone width, from local builds of production `main` (`web-01…11` on 13 Dec, `web-12…22` on 15 Dec, sandbox payments) |

## Codebases audited

| Layer | Repository | 13 Dec | 15 Dec |
|---|---|---|---|
| Mobile | `Hand2Mart/h2m-native` `main` | `2b5871a` | `05fd524` (docs only since) |
| Web | `Hand2MartIndia/hand2mart-wheels-hub` `main` = `prod1` | `7f31989` | `6a0a1f3` (#33, #34) |
| API | `Hand2MartIndia/H2M-MVP-1-backend` `main` = `prod1` | `5bb862e` | `06cbe7c` (#31) |
| AI service | `Hand2Mart/h2m-agentic-engine` `main` = `prod1` | `934d190` | `934d190` (no change) |

## The short version

The mobile app talks to the right backend in the right way: REST and `/ws/chat` on the Node API, never the engine directly. It is missing what the web app gained since 6 December.

**From 13 Dec (02):**

| | Gap | Priority | Size |
|---|---|---|---|
| G1 | Dealer sign-up from the app is **broken**: the API now requires the three policy agreements (`400 invalid_policies`, reproduced locally) | P0 | S |
| G2 | No consent: no policy gate, no sign-in checkbox, and the API doesn't enforce it server-side | P0 | M |
| G3 | No closed launch: Sell is open to everyone, buyers hit `403 dealer_only`, no waitlist | P0 | S |
| G4 | RC detail on the car page: status states, State & RTO, record checks | P1 | S |
| G5 | RC transfer: opt-in, consent, the 409 retry, progress for buyer and dealer | P1 | M |
| G6 | Vehicle history on demand: car page row, paid-report sheet, chat offer | P1 | M |
| G7 | Agentic facilitation for dealers: the assistant card that shares or uploads the documents a buyer asks for | P1 | M |
| G8 | Agent chat rendering: cards, quick replies, Confirm/Cancel, comparison, document and history notes, flags, deep links | P1 | L |
| G9 | PDI inspection booking | P1 | M |
| G10 | One brand: web tokens, `glow`/`wa`/`soft` CTAs, opening animation, real icon and splash | P2 | L |
| G11 | Support contact form instead of `mailto:`; Help links point at staging | P2 | S |
| G12 | Chat socket watchdog and `dealer_verification` frames | P2 | S |
| G13 | Tokens in AsyncStorage instead of SecureStore | P2 | S |

**From the 14 Dec payments round (04).** Everything is behind `PAYMENTS_ENABLED`, which is off in production.

| | Gap | Priority | Size |
|---|---|---|---|
| G14 | Payments config read without the token (allowlist never matches), stale type, wallet "Reserve ₹1,000" not hidden | P0 | S |
| G15 | No checkout: Cashfree React Native SDK (dev build), order → pay → **verify**, phone sheet, status screen | P0 | M + spike |
| G16 | Paid reservation: Reserve card, "Reserved for you until …", cancel | P1 | M |
| G17 | Car History purchase and report screen | P1 | M |
| G18 | Pay to complete the purchase (switch off, owner decision) | P1 | S |
| G19 | Payments and refunds list | P1 | S |
| G20 | Dealer plan screen | P1 | S–M |
| G21 | Announcement card/banner, themes and animations | P2 | M |
| G22 | A notification tap opens nothing; new kinds need icons and links | P1 | S |
| G23 | Push in the app (needs **B1**: the API accepts browser Web Push only) | P2 | M |
| E1 | **Engine:** the agent says "can't take a booking deposit" while paid reservations are on (reproduced locally) | P0 before payments open | S–M |

**Backend gaps (separate API PRs):**
- **B1:** app push tokens.
- **B2:** mark bookings paid online.
- **B3:** app return URL, only if the SDK spike fails.

Sizes: S ≤ 1 day, M 2–3 days, L 4–5 days. The **current** order of work (about 7 weeks for one developer, step 0 being a 1–2 day Cashfree SDK spike) is in [04 §5](04-update-technical.md#5-updated-order-of-work). The owner decisions are in [02 §8](02-technical.md#8-open-decisions-for-the-owner) and [04 §7](04-update-technical.md#7-owner-decisions). The most urgent new ones:
- the **store-billing check** for the report and dealer plans inside the app;
- the **engine fix E1** before payments open.

## How this was checked

- On both dates the API, engine and web app were run locally against a private database with seeded test accounts. **Production was not touched.**
- On 15 Dec, payments ran against the **Cashfree sandbox**. A reservation was paid with Cashfree's test UPI handle, verified, and seen from the buyer and dealer sides (04 §6.1).
- The P0 breaks were reproduced with the exact requests the app or the agent makes (02 §7.1, 04 §3).
- The mobile app's own build could not run on the audit machine (Expo SDK 58 needs Node ≥ 22.13), so its current state is described from the code, with file and line references.
