# Kalesh · Group-size question packs

These files supply group-size prompts in **Advanced Mode**. Use the local dashboard’s **Group packs** tab to edit them.

| Active players | Pack | What changes |
| --- | --- | --- |
| 2 | [Duo](duo.json) | One-on-one stories, shared decisions and playful impressions |
| 3 | [Trio](trio.json) | Two friends give clues, break ties or play rival judges |
| 4–6 | [Crew](crew.json) | Give everyone a role, plan a trip, split tasks or vote |
| 7–12 | [Party](party.json) | Teams, crowd reactions and performances that don't require everyone to take a turn |

The original packs contain **72 truths, 108 dares, 180 Never Have I Ever statements and 180 Would You Rather dilemmas**. Each dilemma counts once. Each file contains all nine combinations of Fun, Spicy and Deep with Easy, Medium and Hard. Easy is a quick warm-up. Medium asks for a story or a little improvisation. Hard adds a twist, a harder choice or more personal reflection.

## How to add a prompt

1. Open the file for the number of people you want to write for. Choose a genre and difficulty under `prompts`, such as `prompts.Fun.Hard`.
2. Add a quoted question to `truth`, or an instruction to `dare.either`, `dare.together` or `dare.call`. The selected player is “you”. The person giving them the prompt is “the asker”. A call dare should work with the camera off.
3. For `never`, include the full sentence starting with “Never have I ever”. For `rather`, add a pair of choices like `["Plan a trip for {count}", "Let everyone else plan it"]`. Each choice should make sense after “Would you rather”.
4. Keep the prompt playable at both ends of its player range. Use `{count}` for everyone and `{others}` for everyone except the current player. With five players these become 5 and 4. Use natural wording when the number adds nothing. Keep the rendered prompt within 200 characters.

Each combination starts with two truths, one shared dare, one in-person dare, one call dare, five statements and five dilemmas. Truths work in either setting. For example, in a three-person call, a dare can come from either `dare.either` or `dare.call`.

## How the game uses the packs

The server counts connected players when choosing a suggestion or a new voting question. A current vote keeps its original wording. Never Have I Ever and Would You Rather use group packs first, then unused standard choices. Most Likely To has dedicated group-size questions in [advanced.ts](../worker/advanced.ts).

For Advanced Truth or Dare, Fun and Deep use these files. Spicy falls back to friendly Fun prompts when matching is unavailable. Keep Fun and Deep prompts friendly.

## Custom questions

The **Custom** tab edits [custom.json](custom.json). Each audience (Singles or Couples) has three levels. Under each level, `truth` and `dare` accept lists for `either`, `call` and `together`. Use `never` for statements, `likely` for Most Likely To and `rather` for pairs of options. Each name counts as up to 16 characters toward the 200-character limit.

In Custom Truth or Dare, `{player}` is the selected player and `{match}` is the asker. Shared votes use one eligible pair for the entire round. Custom templates take priority until used, then the game draws from the usual packs. With an unmatched player, shared votes stay friendly.

See the [setup instructions](../README.md#advanced-mode) for private preferences, matching and custom prompt approval.
