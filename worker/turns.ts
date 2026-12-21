import { type Nominee, type TurnView, type Settings, type Kind, spinMs } from '../src/shared'
import prompts from './truth-prompts.json'
import { custom } from './custom'

type Seat = Nominee & { connection: string | null }
export type Turn = Omit<TurnView, 'now'> & { seen: string[] }
const connected = (seats: Seat[]) =>
  seats.filter((s) => s.connection).map(({ id, name, avatar }) => ({ id, name, avatar }))
const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)]

export function createTurn(seats: Seat[], rounds: number): Turn {
  return {
    id: crypto.randomUUID(),
    phase: 'ready',
    players: connected(seats),
    number: 0,
    rounds,
    seen: [],
    completed: 0,
    stopsAt: 0,
  }
}
export function spin(t: Turn, seats: Seat[], now: number) {
  if ((t.phase !== 'ready' && t.phase !== 'done') || t.number >= t.rounds)
    return 'This turn is still in progress or the game is over.'
  const players = connected(seats)
  if (players.length < 2) return 'Two connected players are needed.'
  let pool = players.filter((p) => !t.seen.includes(p.id))
  if (!pool.length) {
    t.seen = []
    pool = players.filter((p) => p.id !== t.selected)
  }
  const winner = pick(pool)
  t.seen.push(winner.id)
  t.players = players
  t.previous = t.selected
  t.selected = winner.id
  t.id = crypto.randomUUID()
  t.phase = 'spinning'
  t.number++
  t.prompt = undefined
  t.kind = undefined
  t.skipped = undefined
  t.stopsAt = now + spinMs
}
export function reconcileTurn(t: Turn, seats: Seat[], now: number) {
  if (t.phase === 'ready') t.players = connected(seats)
  if (t.phase === 'spinning' && t.stopsAt <= now) t.phase = 'choose'
  if (t.selected && t.phase !== 'done' && !seats.some((s) => s.id === t.selected)) {
    t.skipped = true
    t.phase = 'done'
  }
}
export function turnView(t: Turn): TurnView {
  const { seen, ...visible } = t
  return { ...visible, now: Date.now() }
}
export function choose(t: Turn, kind: Kind, settings: Settings, previous: Record<string, string[]>) {
  const { genre, level, place } = settings
  if (!place || t.phase !== 'choose') return 'You cannot choose right now.'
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
  t.prompt = pick(pool)
  used.push(t.prompt)
  previous[key] = used
  t.kind = kind
  t.phase = 'prompt'
}
