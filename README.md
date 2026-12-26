# Kalesh

A laptop-first private lobby for 2–12 friends with eight playable games.

## Two Truths and a Lie

Start with 2–12 players. Everyone has two minutes to write two truths and one lie about themselves, up to 100 characters each. Pick **Lock statements** to submit. Guessing starts as soon as everyone submits or the timer expires. Unsubmitted drafts are skipped, and those players can still guess.

Before starting, the host chooses **Guessing time** for each player’s turn. The options are **30 seconds** (default), **1 minute** and **2 minutes**. Replays keep this setting. Writing time stays at two minutes.

The room sees one person’s three shuffled statements at a time. Everyone except the author picks the lie and locks their guess. Once everyone guesses or time runs out, the game labels both truths and the lie and shows vote totals. Each correct guess earns one point. The host advances to the next player and opens the final scores after the last reveal.

Players joining mid-game can watch and join the next game. A refresh keeps locked submissions and guesses, but clears unsent drafts. Each set leaves the live game when the host moves past its reveal.

## Word Grid

Choose an 8×8, 12×12, 16×16 or 20×20 board. The host starts with at least two connected players. A random player goes first, then play follows the displayed order. Place one A–Z letter in any empty square and confirm. Each move is permanent, even when it scores zero.

On a phone, spread two fingers to zoom in and pinch them together to see the whole board. Drag with one finger to move around.

The room finds the longest dictionary word of at least two letters through the new tile in each direction, left to right and top to bottom. Words cannot cross empty squares. Adding L to TAPEDA scores five for PEDAL. Completing CAT and CAR together earns six points. Extending CAT to CATS earns four more.

Each spelling scores once per board. A repeated longest word never gives points for a shorter word inside it. For equally long words on one line, the game prefers an unscored word, then the leftmost or topmost match. The highest score when the board fills wins, and ties are shared.

Late arrivals watch until the next game. A disconnected player keeps their turn during the room’s reconnect window. A player who leaves permanently drops out of rotation and cannot win, but their letters remain. Play stops if fewer than two participants remain.

### Group votes

Choose **Appeal** beside your points to propose an unscored word, even if the move already scored or repeated a word. Your letter is selected. Tap either or both ends of a continuous word across or down through it, then press **Ask for approval**. Only letters on the board when you moved qualify. You can submit one claim per move until you place your next letter.

Use the red × beside an automatic score or in **Words** to vote for removal. Only other connected players on the board vote. The player who earned the score cannot vote, and spectators cannot vote. The first × counts as a removal vote. With two players, the other player decides.

If your word loses its points, choose **Appeal** above the board or in **Words**. The other players get a fresh vote on restoring the original points. You can appeal each removed word once. The result is final.

Each vote needs more than half of the eligible players. Voting stays open for up to 30 seconds while play continues. Without a majority, scores stay unchanged. Removing points leaves the letters in place and the spelling remains used. A finished board updates its winners after voting.

### Dictionary

The worker uses a bundled [English Speller Database release](https://github.com/en-wl/wordlist/tree/rel-2026.02.25) at level 80, with British and American spelling, including standard inflections. It accepts lowercase source entries of 2–16 ASCII letters, filters out tagged abbreviations, some measurement units and nonwords, then converts to uppercase. The list can include unfamiliar words and omit genuine ones. No external lookups are required. See the [SCOWL copyright and license notices](public/SCOWL-Copyright.txt).

To regenerate the checked-in dictionary, run `python -X utf8 combine.py create-db scowl.db` in a fresh checkout of the linked release. From the Kalesh root, run `python scripts/word-grid.py <path-to-checkout>`. Normal builds use the generated file directly.

## Anonymous Confessions and The Hot Seat

Invite at least two friends. The host selects a genre, difficulty and 3, 5 or 10 rounds. Genre and difficulty change the writing suggestions. Press **Another idea** for a new suggestion or write your own. Each eligible player has 60 seconds to send one card of up to 140 characters or pass. Neither game has a named mode.

- **Anonymous Confessions** requires three submitted confessions. Cards are shuffled and shown one at a time. The host advances to the next card. **Hide for me** hides the current card locally.
- **The Hot Seat** rotates through connected players. Everyone except the seated player can send one question. With at least two questions, the seated player privately previews each one, then chooses **Skip privately** or **Share with group**. Answer out loud, then press **Done answering**. The host can dismiss a shared question. The host or seated player can end the turn without revealing the remaining cards.

The round closes when everyone responds or time runs out. Too few entries means nothing is shown. People joining late wait until the next round. If a participant leaves permanently, the remaining cards are cleared. A refresh within the reconnect window restores the current view. An unsent draft stays only in the current page.

### Privacy of cards

The server processes the session and text together on submission. It keeps card text separate from participation records and sends the acknowledgement only to its author. No author or timestamp is attached to revealed cards. During private review, the host sees the question only if they are the seated player. Friends may recognise wording or save a screenshot. Do not include sensitive or identifying details.

Skipped cards disappear from the live queue. Ending a game or abandoning review or reveal for five minutes clears any remaining cards. Replays start with an empty queue. On hosted Cloudflare deployments, [SQLite storage recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) can retain earlier data for up to 30 days.

## Choose the questions

The host picks **Fun**, **Spicy** or **Deep**, then **Easy**, **Medium** or **Hard**. Each combination has its own prompt pool. Difficulty changes the prompts, not the time limit. Everyone sees the settings in the lobby. They stay fixed during play and replay. End the game to choose different settings.

The three voting games have a **Show names at reveal** switch. Most Likely To and Never Have I Ever start in Anonymous mode. Would You Rather starts in Named mode. Named mode groups names and avatars under each choice when the round ends. Anonymous mode displays totals only. People can still infer answers in small groups, especially with two players.

## Advanced Mode

The host can choose **Standard** (default) or **Advanced** for Truth or Dare, Never Have I Ever, Would You Rather and Most Likely To. Advanced adapts to the number of connected players. In **Advanced → Spicy**, only the host chooses **Custom** or **Play friendly** for the room. Friendly play starts without personal details. Custom opens a private form on every device, including players joining during setup. Use **Edit details** to change your answers. Returning to friendly play clears the room's saved choices.

- Choose gender and relationship. Male and female singles match automatically with singles of the opposite gender. Choose **My partner is here** to select a partner. Once confirmed, partners match only with each other, regardless of gender. With a partner away, a pending request or no eligible match, play stays friendly. New arrivals play friendly until setup.
- Only the player sees their settings. The recipient sees the requester's name. Shared prompts and bottle outcomes may give clues about matches. Use **Switch to friendly** during play to stop future matching. Any private review or revealed prompt involving you ends. Voting changes apply to the next round.
- Advanced custom Truth or Dare text goes to the selected player for private review. They can share, request another or pass. Reviewers decide whether the text is appropriate. Kalesh does not interpret the contents of free text.
- The server stores settings with the temporary room. Returning to the lobby or turning off Advanced Spicy clears them. No separate account or external matching service is needed.

## Truth or Dare

1. Choose **Sitting together** for in-room challenges or **On a call** for voice-friendly prompts. Use your own call service. Each setting has 45 truths and 45 dares across nine genre and difficulty combinations.
2. Choose a genre, difficulty and 3, 5 or 10 turns. With 2–12 players online, the host starts the game and spins the bottle.
3. The base points to the asker and the cap points to the player. The server draws from all directed pairs of connected players, favoring people with fewer turns in each role. A stable group cycles through every pairing before any repeats, including across replays. Two players alternate.
4. The player picks **Truth** or **Dare**. The asker can write up to 200 characters or preview a suggestion from the matching pack. **Try another** changes the suggestion. **Write my own** returns to the local draft. Only the asker sees suggestions until they send one. Refreshing clears an unsent typed draft.
5. The room sees the sent prompt. The player answers out loud or performs the dare and taps **Done**. They can **Pass** at any point after the spin. The bottle spins again automatically until the last turn. A player who joins can participate on the next spin.

## Manage questions on your computer

Double-click **Kalesh Admin.cmd** on Windows or run `npm run admin` from the project directory. Bookmark [Custom questions](http://127.0.0.1:5178/custom) in the browser that opens. You can close the tab and use the same bookmark while the launcher is running. Press Ctrl+C in the launcher to stop the editor. After a restart, run the launcher again to reconnect your browser. Windows does not start the editor automatically.

The launcher connects your browser using a private single-use link that expires after two minutes. If the tab doesn't appear, copy that link from the terminal to a browser on this computer. Only bookmark the clean address above. The editor listens on this PC alone and rotates its access key each time the server starts. Anyone with write access to the project files can also edit the packs directly.

Choose **Standard** and a game. Search within the game, filter by genre and difficulty, or narrow Truth or Dare by type and setting. Click **Add question**, the pencil to edit, or the bin to review and confirm removal. Each voting pack needs ten entries for a full match. Each Truth or Dare list and each writing suggestion list needs two for another suggestion. At the minimum, edit in place or add a replacement first.

Choose **Custom → a game → Add question** to write a [matched question](question-packs/custom.json) for **Advanced → Spicy → Custom**. Pick **Singles** or **Couples**, then a difficulty. Truth or Dare also has a type and setting. Click a name button to insert `{player}` or `{match}` at the cursor. Try “What would {player} and {match} call their podcast?” The preview uses sample names. The pencil lets you change the text or move it to the other audience.

- In Truth or Dare, `{player}` answers or performs and `{match}` asks. A named suggestion uses the pair chosen by the bottle.
- In Never Have I Ever, Most Likely To and Would You Rather, everyone sees the same question about one eligible pair. Both options use the same names. The audience setting determines who can be named. Everyone still votes. If anyone connected has no eligible match, the room gets friendly questions.

Standard changes save to [Truth or Dare](worker/truth-prompts.json), [voting prompts](worker/voting-prompts.json) and [writing ideas](src/card-ideas.json). The editor also manages [group packs](question-packs/README.md). [Extra fallback prompts](worker/advanced.ts) and [code-only extensions](worker/custom.ts) are separate. The dashboard has no access to room data or player submissions. Keep personal details out of shared files.

Restart `npm run dev` for a local game preview. Review and commit your changes, then run `npm run deploy` when ready to publish your packs. The dashboard runs in memory on loopback and stays out of the production build. Run `npm run test:admin` to test against temporary copies.

## Never Have I Ever and Would You Rather

Invite at least one friend. The host picks a game for the room, chooses 3, 5 or 10 rounds, then starts. Never Have I Ever has 100 standard prompts and Would You Rather has 130. Pick an answer and press **Lock answer** or pass. Nobody loses a life, earns points or gets eliminated.

- **Never Have I Ever** offers “I have” and “I haven’t”.
- **Would You Rather** reveals animated percentages and counts on each side. Only submitted choices count toward the percentages. If everyone passes or times out, there is no split.

Both use a 30-second timer and reveal early when everyone responds. The recap shows totals for the rounds each player joined. Live choices stay hidden from other players until the reveal. Anonymous mode keeps response status separate from counts and does not create named groups.

## Play Most Likely To

1. Invite at least two friends. For a local test use three separate browser profiles with independent cookies.
2. As host, open Most Likely To, choose **Pick for the room**, then choose 3, 5 or 10 rounds and press **Start game**. Ready indicators are optional.
3. Pick a friend and press **Lock vote**, or pass. Each player gets one response per prompt and cannot vote for themselves. The 30-second countdown ends early when everyone responds.
4. Look at the totals together. Tied leaders share the reveal. Passes and timeouts add no votes. The host advances, opens the recap after the final round and can play again or return everyone to the lobby.

Mid-round arrivals join the next round. With fewer than three connected participants, voting pauses for reconnection. If a departure or an expired seat leaves fewer than three participants, the unfinished game closes and everyone returns to the lobby.

Each browser receives the response count and its own locked status during voting. In Named mode the reveal shows who picked each friend. Anonymous mode keeps participation separate from totals.

## Run on this computer

Use Node 22.18 or newer and npm. From the project directory run

```sh
npm ci
npm run dev
```

Open [Kalesh locally](http://127.0.0.1:8787). Create a room, open Invite and copy the link. Paste it into a separate browser profile or a private window to join as another player. A second tab in the same profile takes over your existing seat. Keep the same hostname for both windows.

The local server listens on this computer only. For remote friends, a public HTTPS deployment is needed. The invite dialog includes a QR code on non-loopback hosts. Keep Wrangler's local development and inspection endpoints private.

## Project guide

- `src/main.tsx` renders the React screens and manages the live connection. `src/style.css` and `public/` provide the typography, layout and original artwork.
- `src/shared.ts` describes the eight games, player capacity and the public lobby snapshot.
- `worker/two-truths.ts` manages private statements, timed guesses and scores. `src/TwoTruths.tsx` renders the writing form, guessing rounds and reveals.
- `worker/cards.ts` handles collection, private review, sharing, expiry and turn rotation. `src/AnonymousGame.tsx` contains the writing suggestions and card screens.
- `worker/rounds.ts` owns per-game question bags, eligibility, response handling and per-player views. `worker/choices.ts` holds the two-choice prompt packs. `src/Game.tsx` and `src/Choices.tsx` display the synchronized timer, answer forms, reveals and recap. The room schedules its earliest pending deadline, including the response cutoff.
- `worker/index.ts` serves room requests and real-time updates. Each room has one Durable Object with a small SQLite-backed record. Validated HTTP commands change the room. WebSockets distribute player-specific snapshots.
- `wrangler.jsonc` configures the Worker, static assets, room binding, entry rate limit and SQLite migration. `dist/` is the production frontend. The earlier plan and simulated walkthrough are outside that directory.
- `npm run build` checks browser and Worker types separately and builds the frontend. Restart the dev command after editing the frontend to rebuild it.
- `npm test` runs the Playwright suite and starts a local server if needed. Windows uses installed Edge. On other systems install Chromium with `npx playwright install chromium`.
- `npm run deploy` publishes to the configured Cloudflare account. Only run it when ready to publish and after confirming the target Worker name. No hosted service or account credentials are needed for local testing.

## Session rules

A six-character room code allows a new player to join while the room is unlocked and has space. Joining sets an HTTP-only room-scoped cookie. The server stores its digest separately from the public player information. Removing a guest revokes their seat. Lock the room to prevent new joins while retaining existing players.

An explicit host departure passes control immediately. On a dropped connection the server reserves the seat for 60 seconds and transfers hosting after 30 seconds if another player is online. A game change clears readiness. Empty rooms close and inactive rooms expire after two hours. Local development state stays under `.wrangler/`.
