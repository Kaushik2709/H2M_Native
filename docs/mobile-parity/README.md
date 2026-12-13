# Mobile parity pack

This pack lists everything the Hand2Mart mobile app needs to match the live web app and the API that both apps share, in one place.

| Document | Read it for |
|---|---|
| [01-design.md](01-design.md) | **Design:** brand alignment with the web, the opening animation, the CTA accent system and where each accent goes, and the missing screens and motion (**D1–D12**) |
| [02-technical.md](02-technical.md) | **Technical:** how the web app is built, the API guidelines the app must follow, the gap register (**G1–G13**), the change set, the order of work, verification and open decisions |
| [screens/](screens/) | Reference screenshots of the web app (375 × 812), taken on a local build of production `main` |

## Codebases audited (13 Dec 2026)

| Layer | Repository | Commit |
|---|---|---|
| Mobile | `Hand2Mart/h2m-native` `main` | `2b5871a` |
| Web | `Hand2MartIndia/hand2mart-wheels-hub` `main` = `prod1` | `7f31989` |
| API | `Hand2MartIndia/H2M-MVP-1-backend` `main` = `prod1` | `5bb862e` |
| AI service | `Hand2Mart/h2m-agentic-engine` `main` = `prod1` | `934d190` |

## The short version

The mobile app talks to the right backend in the right way: REST and `/ws/chat` on the Node API, never the engine directly. It is missing what the web app gained between 6 and 12 December:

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

Sizes: S ≤ 1 day, M 2–3 days, L 4–5 days. The suggested order (about 4.5 weeks for one developer) is in [02 §6.5](02-technical.md#65-order-of-work). The owner decisions it needs are in [02 §8](02-technical.md#8-open-decisions-for-the-owner).

## How this was checked

- The API, engine and web app were run locally against a private database with seeded test accounts. Production was not touched.
- The two P0 breaks were reproduced with the exact request bodies the app sends (02 §7.1).
- The mobile app's own web preview could not run on the audit machine (Expo SDK 58 needs Node ≥ 22.13), so its current state is described from the code, with file and line references.
