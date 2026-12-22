import { type Nominee, type TurnView, type Settings, spinMs, promptLimit } from '../src/shared'
import prompts from './truth-prompts.json' with { type: 'json' }
import { custom } from './custom'

type Seat = Nominee & { connection: string | null }
type Pair = { asker: string; selected: string }
export type Turn = Omit<TurnView, 'now'> & { usedPairs: Pair[] }
const connected = (seats: Seat[]) =>
  seats.filter((s) => s.connection).map(({ id, name, avatar }) => ({ id, name, avatar }))
const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)]

export function createTurn(seats: Seat[], rounds: number, previous?: Turn): Turn {
  return {
    id: crypto.randomUUID(),
    phase: 'ready',
    players: connected(seats),
    number: 0,
    rounds,
    usedPairs: previous?.usedPairs ?? [],
    completed: 0,
    stopsAt: 0,
  }
}

// Draw without replacement. Prefer underused roles while keeping every unused pair possible.
function drawPair(t: Turn, players: Nominee[]): Pair {
  const pairs = players.flatMap((a) =>
    players.filter((b) => b.id !== a.id).map((b) => ({ asker: a.id, selected: b.id })),
  )
  const same = (a: Pair, b: Pair) => a.asker === b.asker && a.selected === b.selected
  const last = t.usedPairs.at(-1)
  let available = pairs.filter((p) => !t.usedPairs.some((used) => same(used, p)))
  if (!available.length) {
    t.usedPairs = []
    available = pairs.filter((p) => !last || !same(p, last))
  }
  const weighted = available.map((pair) => {
    const asked = t.usedPairs.filter((p) => p.asker === pair.asker).length
    const played = t.usedPairs.filter((p) => p.selected === pair.selected).length
    return { pair, weight: 1 / ((1 + asked) * (1 + played)) ** 2 }
  })
  let roll = Math.random() * weighted.reduce((sum, item) => sum + item.weight, 0)
  const chosen =
    weighted.find((item) => {
      roll -= item.weight
      return roll < 0
    }) ?? weighted.at(-1)!
  t.usedPairs.push(chosen.pair)
  return chosen.pair
}

export function spin(t: Turn, seats: Seat[], now: number) {
  if ((t.phase !== 'ready' && t.phase !== 'done') || t.number >= t.rounds)
    return 'This turn is still in progress or the game is over.'
  const players = connected(seats)
  if (players.length < 2) return 'Two connected players are needed.'
  const pair = drawPair(t, players)
  t.players = players
  t.asker = pair.asker
  t.selected = pair.selected
  t.fromAngle = t.angle ?? 0
  // Use an even number of seats so the two ends line up even with an odd group.
  const slots = players.length + (players.length % 2)
  t.angle = (players.findIndex((p) => p.id === pair.selected) * 360) / slots
  t.id = crypto.randomUUID()
  t.phase = 'spinning'
  t.number++
  t.prompt = undefined
  t.suggestion = undefined
  t.kind = undefined
  t.skipped = undefined
  t.nextSpinAt = undefined
  t.stopsAt = now + spinMs
}

function finish(t: Turn, skipped: boolean, now: number) {
  t.phase = 'done'
  t.skipped = skipped
  t.prompt = undefined
  t.suggestion = undefined
  if (!skipped) t.completed++
  if (t.number < t.rounds) t.nextSpinAt = now + 1800
}

export function reconcileTurn(t: Turn, seats: Seat[], now: number) {
  // Older rooms may still contain a single-player wheel turn.
  t.usedPairs ??= []
  const present = new Set(seats.map((s) => s.id))
  t.usedPairs = t.usedPairs.filter((p) => present.has(p.selected) && present.has(p.asker))
  if (t.phase === 'ready') t.players = connected(seats)
  if (t.phase === 'spinning' && t.stopsAt <= now) t.phase = 'choose'
  if (
    t.phase !== 'ready' &&
    t.phase !== 'done' &&
    (!t.selected || !present.has(t.selected) || !t.asker || !present.has(t.asker))
  ) {
    finish(t, true, now)
  }
  if (t.phase === 'done' && t.number < t.rounds && (t.nextSpinAt ?? 0) <= now) {
    t.nextSpinAt = undefined
    if (connected(seats).length >= 2) spin(t, seats, now)
  }
}

export function turnView(t: Turn, me: string): TurnView {
  const { usedPairs, suggestion, ...visible } = t
  const view: TurnView = { ...visible, now: Date.now() }
  if (t.phase === 'ask' && t.asker === me && suggestion) view.suggestion = suggestion
  return view
}

export function suggest(t: Turn, settings: Settings, previous: Record<string, string[]>) {
  const { genre, level, place } = settings
  const kind = t.kind
  if (!place || !kind || t.phase !== 'ask') return 'You cannot request a suggestion right now.'
  const deck: string[] = [...prompts[genre][level][place][kind]]
  for (const item of custom) {
    if (
      item.game === 'truthOrDare' &&
      item.place === place &&
      item.kind === kind &&
      item.genre === genre &&
      item.level === level
    )
      deck.push(item.text)
  }
  const key = [genre, level, place, kind].join(':')
  const used = previous[key] ?? []
  let pool = deck.filter((q) => !used.includes(q))
  if (!pool.length) {
    pool = deck.filter((q) => q !== used.at(-1))
    used.length = 0
  }
  t.suggestion = pick(pool.length ? pool : deck)
  used.push(t.suggestion)
  previous[key] = used
}

export function sendPrompt(t: Turn, value: unknown) {
  if (t.phase !== 'ask') return 'Wait for the player to choose.'
  const prompt =
    value === undefined
      ? t.suggestion
      : typeof value === 'string'
        ? value.trim().replace(/\s+/g, ' ')
        : ''
  if (!prompt || prompt.length > promptLimit || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(prompt))
    return 'Enter a prompt of 1–' + promptLimit + ' characters or get a suggestion.'
  t.prompt = prompt
  t.suggestion = undefined
  t.phase = 'prompt'
}

export function playerAction(
  t: Turn,
  action: 'choose' | 'finish' | 'pass',
  value: unknown,
  now: number,
) {
  if (action === 'choose') {
    if (t.phase !== 'choose' || (value !== 'truth' && value !== 'dare')) return 'Choose Truth or Dare.'
    t.kind = value
    t.phase = 'ask'
    return
  }
  if (t.phase !== 'prompt' && !(action === 'pass' && (t.phase === 'choose' || t.phase === 'ask')))
    return 'That action is unavailable.'
  finish(t, action === 'pass', now)
}
