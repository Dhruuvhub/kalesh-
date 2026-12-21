import {
  cardLimit,
  cardSeconds,
  hotSeat,
  type CardGame,
  type CardEnding,
  type CardView,
  type Nominee,
} from '../src/shared'

type Seat = Nominee & { connection: string | null }
export interface CardRound {
  id: string
  game: CardGame
  number: number
  rounds: number
  phase: CardView['phase']
  chair?: Nominee
  participants: string[]
  responded: string[]
  rotation: string[]
  deadline: number
  ending?: CardEnding
}

// Content lives separately from eligibility. Never persist a player ID on a card.
export interface Queue {
  read: () => string[]
  write: (texts: string[]) => void
  clear: () => void
}
const reviewLimit = 5 * 60_000
const required = (round: CardRound) => (round.game === hotSeat ? 2 : 3)
function shuffle(items: string[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = items[i]
    items[i] = items[j]
    items[j] = temp
  }
}
export function beginCards(
  game: CardGame,
  seats: Seat[],
  rounds: number,
  now: number,
  previous?: CardRound,
): CardRound {
  const online = seats.filter((s) => s.connection)
  const participants = online.map((s) => s.id)
  let rotation = previous?.rotation ?? []
  let chair: Nominee | undefined
  if (game === hotSeat) {
    let pool = online.filter((s) => !rotation.includes(s.id))
    if (!pool.length) {
      rotation = []
      pool = online.filter((s) => s.id !== previous?.chair?.id)
    }
    const { id, name, avatar } = pool[Math.floor(Math.random() * pool.length)]
    chair = { id, name, avatar }
    rotation = [...rotation, id]
  }
  return {
    id: crypto.randomUUID(),
    game,
    number: (previous?.number ?? 0) + 1,
    rounds,
    phase: 'collect',
    chair,
    participants,
    rotation,
    responded: [],
    deadline: now + cardSeconds * 1000,
  }
}

// Each transition gets a fresh ID. A duplicate skip or share cannot affect a later card.
function change(r: CardRound, phase: CardView['phase'], now: number) {
  r.phase = phase
  r.id = crypto.randomUUID()
  r.deadline = phase === 'done' ? 0 : now + reviewLimit
}
function finish(r: CardRound, queue: Queue, reason: CardEnding) {
  queue.clear()
  r.responded = []
  change(r, 'done', 0)
  r.ending = reason
}
export function settleCards(r: CardRound, queue: Queue, seats: Seat[], now: number) {
  if (r.phase === 'done') return
  if (r.participants.some((id) => !seats.some((s) => s.id === id))) {
    finish(r, queue, 'departed')
    return
  }
  if (r.phase !== 'collect') {
    if (now >= r.deadline) finish(r, queue, 'expired')
    return
  }
  if (now < r.deadline && r.responded.length < r.participants.length - (r.chair ? 1 : 0)) return
  const cards = queue.read()
  if (now >= r.deadline + reviewLimit) return finish(r, queue, 'expired')
  if (cards.length < required(r)) return finish(r, queue, 'insufficient')
  shuffle(cards)
  queue.write(cards)
  r.responded = []
  change(r, r.chair ? 'review' : 'reveal', now)
}

export function cardCommand(
  r: CardRound,
  queue: Queue,
  me: string,
  host: boolean,
  action: unknown,
  value: unknown,
  now: number,
) {
  if (r.phase === 'done' || now >= r.deadline) return 'This turn has closed.'
  if (action === 'endTurn') {
    if (!host && me !== r.chair?.id) return 'Only the host or seated player can end the turn.'
    finish(r, queue, 'ended')
    return
  }
  if (action === 'submitCard') {
    if (r.phase !== 'collect' || me === r.chair?.id || !r.participants.includes(me))
      return 'You can’t submit a card right now.'
    if (r.responded.includes(me)) return 'You already responded.'
    if (value !== null) {
      if (typeof value !== 'string') return 'Enter a message or pass.'
      const text = value.trim().replace(/\s+/gu, ' ')
      if (
        !text ||
        !/[\p{L}\p{N}\p{P}\p{S}]/u.test(text) ||
        /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(text) ||
        Array.from(value).length > cardLimit
      )
        return 'Write 1–140 characters or pass.'
      const cards = queue.read()
      cards.push(text)
      queue.write(cards)
    }
    r.responded.push(me)
    return
  }
  const seated = r.chair?.id === me
  if (action === 'shareCard' && seated && r.phase === 'review') {
    change(r, 'reveal', now)
    return
  }
  if (
    action === 'discardCard' &&
    ((r.phase === 'review' && seated) || (r.phase === 'reveal' && (host || seated)))
  ) {
    const cards = queue.read()
    cards.shift()
    if (!cards.length) return finish(r, queue, 'complete')
    queue.write(cards)
    change(r, r.chair ? 'review' : 'reveal', now)
    return
  }
  return 'You can’t control this card.'
}

export function cardView(r: CardRound, queue: Queue, me: string): CardView {
  const participating = r.participants.includes(me)
  const view: CardView = {
    id: r.id,
    number: r.number,
    rounds: r.rounds,
    phase: r.phase,
    chair: r.chair,
    deadline: r.deadline,
    now: Date.now(),
    participating,
    submitted: r.responded.includes(me),
    ending: r.ending,
  }
  if (participating && (r.phase === 'reveal' || (r.phase === 'review' && me === r.chair?.id)))
    view.text = queue.read()[0]
  return view
}
