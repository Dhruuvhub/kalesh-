# Kalesh

**Product and architecture proposal · v1**  
A private game night in a browser. Someone opens a room, shares a link and starts a game. Friends use their own laptops or phones and talk in person or over a separate call.

**Agreed scope** — Seven games, a playful cartoon style, laptop-first design, phone support, individual devices and free hosting initially. Anyone can create a private room. No public matchmaking, in-app chat, emoji reactions or shared-device mode.

**Proposed defaults** — 2–12 players, guest nicknames, host selection, five rounds, English prompts, no accounts, no call integration. Keep the same people and room code between games. Only Parallel Minds awards points. Avoid scoring personal stories or rewarding anyone for taking a dare.

The companion [walkthrough](Kalesh-preview.html) is interactive sample UI. Its dark control strip, role switch, sample friends and “Preview” shortcuts are for review only. It does not connect devices. Round times are labels. Prompt variety, reconnect states, moderation, working invitations and live scoring belong to implementation.

## 1. What each player sees

### Laptop layout

Design at 1366 × 768 first, then check 1280 × 720 and 1440 × 900. Use a centered content area up to 1220 px wide. Keep the invite and room identity stable as the screen changes.

```text
┌──────────────────────────────────────────────────────────────────────┐
│  Chilli + Kalesh                               M4NG7S    [Invite +]  │
├─────────────────────────────────────────────────┬────────────────────┤
│  Most Likely To                  Round 2 / 5    │  The gang    6/12  │
│                                                 │                    │
│            Who would book a holiday             │  Dhruv (you)  Host │
│            and forget the tickets?              │  Mira              │
│                                                 │  Kabir             │
│       [ Mira ]     [ Kabir ]     [ Zoya ]       │  Zoya              │
│       [ Neel ]     [ Tara  ]                    │  Neel              │
│                                                 │  Tara              │
│        18s left     4 of 6 ready       Pass     │  [Leave room]      │
└─────────────────────────────────────────────────┴────────────────────┘
```

- 80 px header, 24–32 px gutters, 260–286 px player list. At laptop widths use a 4 × 2 game grid with a “Surprise me” shortcut in slot eight. It chooses an eligible game and opens setup. It never starts a game automatically.
- In play, reserve the main area for one prompt and one primary action. Fit 12 players with a compact roster and up to four voting columns. A private submission changes only the submitter’s controls and shared progress, never the other players’ individual badges.
- At 831–1070 px, use three cards across and a narrower roster. At 830 px and below, collapse the roster into a player-count disclosure. At 560 px and below use two columns and stack text-heavy controls. On very narrow screens allow the invite button to move to a second line.
- Phone targets at least 44 × 44 px. Use 16 px inputs, respect safe areas and keep Send and Pass reachable when the keyboard opens. Don’t require landscape mode.

### Visual direction

Cream dotted paper, dark plum outlines, bright game cards and a mischievous red chilli mascot. Reuse the mascot for the landing page, waiting and reconnecting. Illustrate each game with a distinctive object so players can find it without relying on colour.

| Element | Suggested treatment |
|---|---|
| Ink and paper | #221B32 on #FFF9EA |
| Primary and invite actions | Purple #6845D9 with white lettering, yellow #FFDA4C with plum lettering |
| Titles | Rounded heavy display face, 42–54 px laptop and 30–36 px phone |
| Body and numerals | Readable sans serif, 16–18 px, tabular countdown digits |
| Cards | 20–24 px radius, 2–3 px stroke, short hard shadow |
| Motion | 140 ms press, 300 ms reveal, brief wheel spin. Respect reduced motion and never delay the server for an animation |

### Screen contract

| Screen | Normal path | Important alternative |
|---|---|---|
| Home | Create a room or join with a six-character code | Invite link prefills the code and jumps to identity |
| Identity | Nickname, avatar, confirm | Suggest another name on a duplicate. Explain invalid, full, locked or expired rooms |
| Lobby | Host picks a game. Guests can read the rules. Invite sheet shows link, QR and code | Show “Needs one more player” on ineligible games. Host can lock, remove a player or hand over hosting |
| Setup | Rules, player minimum and 3, 5 or 10 rounds. Host confirms | Guests see the selected rules and who can start. Recheck eligibility at start |
| Collect | Prompt, countdown, private action and Pass | Disable controls until server acknowledgement, then show “Locked in”. On connection loss keep an unsent draft in memory |
| Reveal | One chart, one anonymous card or a matching group | Explicit empty state, shared ties, no invented winner. Never show who passed |
| Recap | Replay or change games. Show points only where they exist | New game clears per-game scores. Return to the same lobby |
| Reconnecting | Freeze inputs, show status and auto-retry | After session expiry offer the join screen, never silently create a new room |

Use visible focus rings, keyboard-operable native controls, labelled choices and text totals beside bars. Announce phase changes and confirmations with a polite live region. Do not announce every second of a countdown. Keep personal content off browser titles and notifications.

## 2. Game rules

Freeze eligible player IDs at the start of a round. Accept one final answer or pass per eligible player. Resolve early when everyone responds, otherwise resolve at the server deadline. Timeouts count as passes. Timed inputs default to 30 seconds for votes and short answers, 60 seconds for longer text. Speaking and performing have no forced countdown.

| Game | Min | Action and resolution |
|---|---:|---|
| Truth or Dare | 2 | Draw from a shuffled rotation of connected players. The server picks the player before the wheel spins. Only they choose Truth, Dare or Pass. Show a curated prompt and allow Done or Pass. No recordings or proof |
| Never Have I Ever | 2 | Choose I have, I haven’t or Pass. Reveal aggregate counts only. Warn that answers can be inferred in small groups |
| Most Likely To | 3 | Choose one eligible friend. No self-vote. Reveal totals per nominee and celebrate all tied leaders. No voter list |
| Would You Rather | 2 | Pick A, B or Pass. Show both counts and percentages using valid responses as the denominator |
| Anonymous Confessions | 3 | Submit up to 140 characters or pass. Require three actual entries to reveal. Shuffle once and show one card at a time, with no author or timestamp. Host may discard a card. Clear the queue on exit |
| The Hot Seat | 3 | Rotate the seat. Everyone else can submit one question of up to 140 characters. Require two questions. Let the seated player privately preview, discard or share each question and answer out loud. The host can end the turn without exposing discarded content |
| Parallel Minds | 2 | Submit up to 40 characters. Normalize Unicode, trim, lowercase and collapse repeated spaces. Match exactly after normalization. A group of k earns k−1 points each. No fuzzy matching. Display grouped answers and cumulative scores for this game |

**Worked example** — “Maggi”, “ maggi ” and “MAGGI” each earn two points. “Noodles” earns zero. A retry never adds points twice.

**Privacy choices** — The anonymous games show no running author activity or per-person status. Use a neutral waiting message until collection closes. If the threshold is missed, discard without revealing. Anyone can locally hide a card or leave. Let the host discard a card for the room. Never advertise guaranteed anonymity. Friends may recognize a story, infer a vote or capture a screenshot.

## 3. Proposed deployment

```text
Laptop or phone
  React + TypeScript + Vite, Tailwind, small Zustand client store
        │
        ├─ GET / and static assets ─────── Cloudflare Workers Static Assets
        ├─ HTTPS create / join ───┐
        └─ WSS room connection ───┴────── Worker gateway
                                             │
                                   normalize code, route by name
                                             │
                                   one Room Durable Object per code
                                     ├─ presence and host policy
                                     ├─ game rules and deadlines
                                     ├─ per-player view builder
                                     └─ private SQLite storage
```

One origin, one deployment and one logical authority per private room. The gateway serves assets and validates entry requests. The room owns membership, phase, random draws, answers, timers, scoring and output privacy. Browsers own layout, animations, local drafts and the countdown display. A host gets extra commands but never receives the raw room record.

Use hibernatable WebSockets. Reconstruct live connections using socket attachments and recover durable state from storage. Do not depend on in-memory maps surviving idle periods. No external database, Redis, account service or AI prompt generation in v1.

### Routes and session identity

| Request | Contract |
|---|---|
| GET / | Home and code entry |
| GET /r/:code | SPA entry. Resume a valid seat or show identity. Opening a link alone never joins or creates a room |
| POST /api/rooms | Validate nickname and avatar, generate a random six-character code without ambiguous letters, atomically claim an unused room and create the host. Retry on collision |
| POST /api/rooms/:code/join | Validate availability and nickname inside the room, reserve a seat, issue a room-scoped session and return the public player ID |
| GET /api/rooms/:code/socket | Upgrade to WSS after allowed-origin and membership checks. Send a fresh player-specific view on connect |
| POST /api/rooms/:code/leave | Idempotent fallback when leaving without a working socket. Revoke the session |

Use an opaque random session credential in a Secure, HttpOnly, SameSite cookie scoped to the room API path. Persist only its digest, bind it to the current room instance and invalidate it on removal or expiry. The invitation code grants admission when open, never permission to control an existing player. A second tab with the same session replaces the first connection. Mark the displaced tab inactive so it does not reconnect in a loop.

Reject unknown origins, oversized messages, invalid enum values and untrusted identity fields. Limit create, join and message rates. Render user text as plain text. Cap nicknames at 16 characters and reject blank or duplicate normalized names. Never put answers or session secrets in URLs, analytics, exception reports or application logs. See [OWASP WebSocket guidance](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html).

### State and messages

```text
LOBBY → SETUP → COLLECT → REVEAL → next COLLECT or RECAP → LOBBY
                     ↳ turn games use PICK → CHOOSE → PERFORM
                     ↳ Hot Seat adds PRIVATE_REVIEW before shared reveal
Any active phase → PAUSED if too few connected → restart round or lobby
Any phase → EXPIRED after inactivity
```

Use one typed protocol version. Every mutating command has a unique action ID. Separate room revision from phase ID. Many players can answer the same phase even if their views have different revisions.

```json
{
  "v": 1, "type": "answer.submit", "actionId": "act_71",
  "roundId": "r2", "phaseId": "p8", "payload": { "targetId": "u3" }
}
```

```json
{
  "v": 1, "type": "room.view", "revision": 34,
  "game": "mostLikely", "roundId": "r2", "phaseId": "p8",
  "phase": "collect", "ready": 4, "eligible": 6,
  "serverNow": 1800000000000, "deadline": 1800000018000,
  "me": { "id": "u1", "submitted": true, "canAdvance": false }
}
```

Example view omits the roster and public prompt for brevity.

- **Host commands** — game.select, game.start, round.next, game.end, room.lock, player.remove, host.transfer, card.discard.
- **Player commands** — answer.submit, round.pass, turn.choose, turn.done, question.share, question.skip, room.leave, view.sync. Only the assigned player can perform a turn-specific command.
- **Server messages** — room.view, action.ack, action.reject, session.replaced, room.closed. Use actionable error codes such as STALE_PHASE, ALREADY_ANSWERED and HOST_ONLY.
- **Processing order** — Authenticate connection, check duplicate action, reconcile overdue deadlines, verify phase and role, validate payload, apply game rules, commit state and receipt atomically, then acknowledge and distribute sanitized views. Never trust client clocks, scores, roles or player IDs.
- **Recovery** — Ignore older revisions, request the current view after a gap, and retry unacknowledged commands with the same ID. Enforce a unique submission per player and round even with a different action ID. Send small complete views initially. Never broadcast a raw state object and hide fields in React.

### Storage and privacy

Use the SQLite backend within each Durable Object. The room itself is the partition. Keep the tables small.

| Record | Fields and lifetime |
|---|---|
| room | Instance ID, host, lock, phase, game, settings, revision, round, active prompt, deadlines and expiration. One row |
| players | ID, seat, nickname, avatar, session digest, reconnect deadline and game score. Remove on leave or expiry |
| rounds | Eligible IDs, role assignments, state, normalized results and score-applied flag. Current round only |
| receipts | Round, player, action ID and receipt status. No answer body. Unique per action and enforce single submission |
| answers | Scoped vote or matching payloads. Anonymous text stored separately in shuffled cards without a player ID. Purge raw input at resolution as soon as possible |
| cards | Random ID and content. Keep only the active anonymous queue and current card. Discard on use, skip, timeout, game change or room closure |
| prompt history | Pack version and used IDs, reset at room expiry. Reshuffle only after a pack is exhausted |

For anonymous submissions, record eligibility separately from the card in the same transaction. Avoid exposing insertion order, submission timestamps, author IDs or network timing to players. The server processes both identity and content, so this protects against disclosure through the game UI and protocol, not a service operator. No history or replay of prior confessions. Clear abandoned anonymous queues after five minutes even if the room remains open.

**Retention disclosure** — Deleting a row removes it from the live game. Cloudflare documents point-in-time recovery for SQLite-backed Durable Objects for up to 30 days. Do not promise immediate permanent erasure. Show the brief privacy notice before anonymous input. If the product requires zero persistent storage for this content, redesign that path before collecting it. [Storage documentation](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)

### Time and failure handling

- Send server time and an absolute deadline once per phase. Clients render the countdown locally and resync after tab sleep. Freeze inputs on expiry and let the room resolve. Avoid per-second network traffic.
- Schedule only the earliest pending deadline. On wake, process all due operations once, record completed transitions and schedule the next. A late or repeated alarm must never duplicate a reveal or score. See [alarm semantics](https://developers.cloudflare.com/durable-objects/api/alarms/).
- Reserve disconnected seats for 60 seconds. After 30 seconds without the host, transfer control to the longest-connected eligible guest. On deliberate host departure transfer immediately. A returning former host rejoins as a player.
- A join during play waits for the next round and receives no current private content. Never backfill a new player into a vote. Below minimum, allow the reconnect window, then cancel the incomplete round without points and return to the lobby. Discard unrevealed sensitive content.
- Expire the room after two hours without meaningful actions. Passive heartbeats do not extend it. Close sockets, revoke sessions and clear storage. A stale link must never restore old membership.

## 4. Code boundaries and delivery

```text
src/
  web/          routes, screens, components, animations, socket client
  shared/       protocol schemas, public views, game IDs and settings
  worker/       HTTP entry, session checks, room routing
  room/         Durable Object, persistence, alarms, view builders
  games/        seven server rule modules and shared voting helpers
  content/      versioned prompt packs validated during build
tests/
  rules/        deterministic game and scoring cases
  room/         storage, timers, privacy, authorization, retries
  browser/      multi-context laptop and phone journeys
```

Each game module defines eligibility, initial state, legal actions, timeout handling, resolution and a per-viewer projection. Inject time and randomness for deterministic tests. Keep server-only question packs and raw answers out of the web bundle. Use versioned pack IDs so deployments do not break ongoing rounds.

### Build order and acceptance checks

1. **First playable slice** — Create, join, invite, lobby and Most Likely To. Three separate browsers can join, vote, see the same tally and return to the room. Inspect every socket payload for leaked votes.
2. **Reliability** — Disconnect a guest, replace a tab, lose the host, simulate a delayed deadline and wake an idle room. Verify one score, one host and no duplicate seats.
3. **Reuse the engine** — Add Never Have I Ever and Would You Rather, then Truth or Dare and Parallel Minds. Test ties, all-pass, skipped turns, Unicode answers and prompt rotation.
4. **Anonymous modes** — Add Confessions and Hot Seat after testing minimum submission thresholds, private preview, redaction, deletion, host access and reconnects. Test an unusual nickname and HTML-like text.
5. **Launch check** — Verify 2, 3, 6 and 12 players across mixed devices, keyboard-only play, narrow phones, long names and reduced motion. Load-test simultaneous rooms, record actual quota use and show a friendly capacity message on failures.

### Free hosting budget

Use one Workers Free project with the included workers.dev address during the trial. Serve assets directly and use hibernatable sockets so idle rooms can sleep. Track dynamic requests, Durable Object requests, active duration, SQLite reads and writes separately. Count indexed writes and deletions when measuring cost.

Published daily allowances include 100,000 dynamic Worker requests, 100,000 Durable Object requests, 13,000 GB-seconds of active duration and 100,000 SQLite rows written. These are different meters. No fixed concurrency promise follows from them. If limits are reached, operations can fail. Keep the free plan until usage data supports a separate upgrade decision.

References — [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [WebSocket hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) and [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/).
