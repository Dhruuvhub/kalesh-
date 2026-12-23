import {
  games,
  mostLikely,
  never,
  rather,
  type Settings,
  type Playable,
  type Mode,
  type Options,
  voteSeconds,
  type Nominee,
  type RoundView,
  type Highlight,
} from '../src/shared'
import { packs } from './choices'
import { custom } from './custom'
import { advancedBallot } from './advanced'
import type { Member } from './matching'

type Seat = Member
export interface Match {
  game: Playable
  options?: Options
  groups?: Record<string, string[]>
  id: string
  phase: RoundView['phase']
  rounds: number
  prompt: string
  template?: string
  nominees: Nominee[]
  responded: string[]
  counts: Record<string, number>
  deadline: number
  remaining: number
  history: (Highlight & { participants: string[]; template?: string })[]
}

// Keep the room's question bag across games. A refill avoids repeats within this match.
export function begin(
  game: Playable,
  mode: Mode | undefined,
  settings: Settings,
  seats: Seat[],
  rounds: number,
  bag: string[],
  history: Match['history'] = [],
): Match {
  const advanced = settings.advanced ? advancedBallot(game, settings, seats, history) : undefined
  const ballot = advanced?.ballot
  const pack = packs[advanced?.genre ?? settings.genre][settings.level]
  const extra = advanced
    ? []
    : custom.filter((q) => q.genre === settings.genre && q.level === settings.level)
  const pairs = new Map(pack.rather.map((pair) => [pair.join(' or ') + '?', pair] as const))
  const deck = game === rather ? [...pairs.keys()] : [...(game === never ? pack.never : pack.likely)]
  for (const q of extra) {
    if (q.game === 'rather' && game === rather) {
      const key = q.options.join(' or ') + '?'
      deck.push(key)
      pairs.set(key, q.options)
    }
    if ((q.game === 'never' && game === never) || (q.game === 'likely' && game === mostLikely))
      deck.push(q.text)
  }
  const group: string[] = []
  if (advanced) {
    if (game === rather)
      for (const pair of advanced.pairs) {
        const q = pair.join(' or ') + '?'
        pairs.set(q, pair)
        group.push(q)
      }
    else group.push(...advanced.texts)
  }
  const unused = (q: string) => !history.some((h) => h.prompt === q)
  // Rebuild the group choices for each round. The room bag handles standard fallbacks.
  let choices: string[] = []
  if (advanced) {
    const pattern = (q: string) => q.replace(/\b\d{1,2}\b/g, '#')
    choices = group.filter((q) => !history.some((h) => pattern(h.prompt) === pattern(q)))
  }
  if (!choices.length) {
    if (!bag.some(unused) || bag.some((q) => !deck.includes(q)))
      bag.splice(0, bag.length, ...new Set(deck))
    choices = bag.filter(unused)
  }
  const prompt = ballot?.prompt ?? choices[Math.floor(Math.random() * choices.length)]
  if (bag.includes(prompt)) bag.splice(bag.indexOf(prompt), 1)
  const nominees = seats
    .filter((s) => s.connection)
    .map(({ id, name, avatar }) => ({ id, name, avatar }))
  const named = mode === 'classic'
  const targets = game === mostLikely ? nominees.map((n) => n.id) : ['a', 'b']
  return {
    game,
    template: ballot?.template,
    options:
      game === never
        ? ['I have', 'I haven’t']
        : game === rather
          ? (ballot?.options ?? pairs.get(prompt))
          : undefined,
    groups: named ? Object.fromEntries(targets.map((t) => [t, []])) : undefined,
    id: crypto.randomUUID(),
    phase: 'voting',
    rounds,
    prompt,
    nominees,
    counts: Object.fromEntries(targets.map((t) => [t, 0])),
    responded: [],
    deadline: Date.now() + voteSeconds * 1000,
    remaining: 0,
    history,
  }
}

// Anonymous rounds retain no mapping from a player to their answer.
export function vote(m: Match, voter: string, target: unknown, now: number) {
  if (m.phase !== 'voting' || now >= m.deadline) return 'Voting is closed.'
  if (!m.nominees.some((n) => n.id === voter)) return 'You can vote next round.'
  if (m.responded.includes(voter)) return 'You already responded.'
  if (target !== null) {
    if (m.options) {
      if (target !== 'a' && target !== 'b') return 'Choose one of the two options.'
      m.groups?.[target].push(voter)
      m.counts[target]++
    } else {
      if (typeof target !== 'string' || target === voter || !m.nominees.some((n) => n.id === target))
        return 'Pick another player.'
      m.groups?.[target].push(voter)
      m.counts[target]++
    }
  }
  m.responded.push(voter)
}

// Called before publishing a snapshot. Seats remain reserved through short disconnects.
export function reconcile(m: Match, seats: Seat[], now: number) {
  if (m.phase !== 'voting' && m.phase !== 'paused') return true
  const minimum = games[m.game ?? mostLikely].min
  const eligible = seats.filter((s) => m.nominees.some((n) => n.id === s.id))
  if (eligible.length < minimum) return false
  const quorum = eligible.filter((s) => s.connection).length >= minimum
  if (m.phase === 'paused') {
    if (!quorum) return true
    m.deadline = now + m.remaining
    m.phase = 'voting'
  }
  if (now >= m.deadline || eligible.every((s) => m.responded.includes(s.id))) {
    m.phase = 'reveal'
    const high = Math.max(...Object.values(m.counts))
    m.history.push({
      number: m.history.length + 1,
      prompt: m.prompt,
      template: m.template,
      participants: m.nominees.map((n) => n.id),
      winners: m.options
        ? []
        : m.nominees.filter((n) => high > 0 && m.counts[n.id] === high).map((n) => n.name),
      split: m.options ? { options: m.options, counts: [m.counts.a, m.counts.b] } : undefined,
    })
    m.responded = []
  } else if (!quorum) {
    m.remaining = m.deadline - now
    m.phase = 'paused'
  }
  return true
}

export function roundView(m: Match, me: string): RoundView {
  const playing = m.nominees.some((n) => n.id === me)
  const view: RoundView = {
    id: m.id,
    phase: m.phase,
    rounds: m.rounds,
    number: m.history.length + Number(m.phase === 'voting' || m.phase === 'paused'),
    nominees: m.nominees,
    prompt: playing ? m.prompt : '',
    now: Date.now(),
    deadline: m.deadline,
    submitted: m.responded.includes(me),
    responses: m.responded.length,
  }
  if (playing && m.options) view.options = m.options
  if (m.phase === 'reveal' && playing) {
    view.counts = m.counts
    if (m.groups) {
      // Return members in roster order so the reveal doesn't expose answer timing.
      view.groups = {}
      const groups = m.groups
      for (const side of Object.keys(groups))
        view.groups[side] = m.nominees.filter((n) => groups[side].includes(n.id)).map((n) => n.id)
    }
  }
  if (m.phase === 'recap')
    view.highlights = m.history
      .filter((h) => h.participants.includes(me))
      .map(({ prompt, number, winners, split }) => ({ prompt, number, winners, split }))
  return view
}
