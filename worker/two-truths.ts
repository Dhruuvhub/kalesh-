import { defaultGuessSeconds, statementLimit, writingSeconds, type TruthsView } from '../src/shared'

type Entry = { author: string; statements: string[]; lie: number }
export interface TruthsGame {
  id: string
  phase: TruthsView['phase']
  deadline: number
  guessSeconds: number
  players: string[]
  entries: Entry[]
  number: number
  guesses: Record<string, number>
  scores: Record<string, number>
}

export function beginTruths(players: string[], now: number, guessSeconds = defaultGuessSeconds): TruthsGame {
  return {
    id: crypto.randomUUID(),
    phase: 'write',
    deadline: now + writingSeconds * 1000,
    guessSeconds,
    players,
    entries: [],
    number: 0,
    guesses: {},
    scores: Object.fromEntries(players.map((id) => [id, 0])),
  }
}

// Discard each set after its reveal. A new ID prevents stale taps on the next player.
function showNext(game: TruthsGame, now: number) {
  game.id = crypto.randomUUID()
  game.guesses = {}
  if (!game.entries.length) {
    game.phase = 'done'
    game.deadline = 0
    return
  }
  game.number++
  game.phase = 'guess'
  game.deadline = now + (game.guessSeconds ?? defaultGuessSeconds) * 1000
}

export function settleTruths(game: TruthsGame, seats: { id: string }[], now: number) {
  if (game.phase === 'done') return true
  const present = new Set(seats.map((s) => s.id))
  game.players = game.players.filter((id) => present.has(id))
  if (game.players.length < 2) return false
  const lostAuthor = game.phase !== 'write' && !present.has(game.entries[0].author)
  game.entries = game.entries.filter((entry) => present.has(entry.author))
  if (game.phase === 'guess') {
    for (const id of Object.keys(game.guesses)) if (!present.has(id)) delete game.guesses[id]
  }
  if (lostAuthor) {
    if (game.phase === 'guess') game.number--
    showNext(game, now)
  } else if (game.phase === 'write') {
    if (now < game.deadline && game.entries.length < game.players.length) return true
    game.entries.sort((a, b) => game.players.indexOf(a.author) - game.players.indexOf(b.author))
    showNext(game, now)
  } else if (game.phase === 'guess') {
    const { author, lie } = game.entries[0]
    if (
      now < game.deadline &&
      game.players.some((id) => id !== author && game.guesses[id] === undefined)
    )
      return true
    for (const id of game.players) if (game.guesses[id] === lie) game.scores[id]++
    game.phase = 'reveal'
    game.id = crypto.randomUUID()
    game.deadline = 0
  }
  return true
}

export function truthsAction(
  game: TruthsGame,
  id: string,
  action: 'submitStatements' | 'guessLie',
  value: unknown,
  now: number,
) {
  if (!game.players.includes(id)) return 'Join the next game to play.'
  if (now >= game.deadline) return 'Time is up.'
  if (action === 'submitStatements') {
    if (game.phase !== 'write' || game.entries.some((e) => e.author === id))
      return 'Writing is closed.'
    if (!Array.isArray(value) || value.length !== 3 || !value.every((s) => typeof s === 'string'))
      return 'Enter two truths and a lie.'
    const statements = value.map((s: string) => s.trim().replace(/\s+/g, ' '))
    if (statements.some((s) => !s || s.length > statementLimit || /[\p{Cc}]/u.test(s)))
      return 'Write 1–' + statementLimit + ' characters per statement.'
    if (new Set(statements.map((s) => s.toLowerCase())).size !== 3)
      return 'Use three different statements.'
    const order = [0, 1, 2]
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    game.entries.push({
      author: id,
      statements: order.map((i) => statements[i]),
      lie: order.indexOf(2),
    })
  } else {
    if (game.phase !== 'guess' || game.entries[0].author === id || game.guesses[id] !== undefined)
      return 'You cannot guess on this turn.'
    if (typeof value !== 'number' || ![0, 1, 2].includes(value)) return 'Pick one statement.'
    game.guesses[id] = value
  }
}

export function nextTruths(game: TruthsGame, now: number) {
  if (game.phase !== 'reveal') return 'Wait for the reveal.'
  game.entries.shift()
  showNext(game, now)
}

export function truthsView(game: TruthsGame, me: string, now: number): TruthsView {
  const { id, phase, players, deadline, number, entries, guesses } = game
  const current = phase === 'guess' || phase === 'reveal' ? entries[0] : undefined
  const votes = Object.values(guesses)
  return {
    id,
    phase,
    players,
    deadline,
    number,
    now,
    total: phase === 'write' ? players.length : number + entries.length - (current ? 1 : 0),
    submitted: phase === 'write' ? entries.some((e) => e.author === me) : guesses[me] !== undefined,
    responses: phase === 'write' ? entries.length : votes.length,
    author: current?.author,
    statements: current?.statements,
    guess: guesses[me],
    lie: phase === 'reveal' ? current?.lie : undefined,
    counts:
      phase === 'reveal' ? [0, 1, 2].map((i) => votes.filter((v) => v === i).length) : undefined,
    scores:
      phase === 'done'
        ? players.map((id) => ({ id, score: game.scores[id] })).sort((a, b) => b.score - a.score)
        : undefined,
  }
}
