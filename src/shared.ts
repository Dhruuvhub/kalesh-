export const games = [
  {
    name: 'Truth or Dare',
    min: 2,
    color: '#ff9c82',
    rules: [
      'The host spins. The cap points to the player, the base to the asker.',
      'The player picks Truth or Dare. The asker writes one or sends a suggestion.',
      'Answer out loud or do the dare, then tap Done. You can also pass.',
    ],
  },
  {
    name: 'Never Have I Ever',
    min: 2,
    color: '#84dcca',
    rules: [
      'Read the statement. Have you ever done it?',
      'Pick “I have” or “I haven’t”. Tap Lock answer or pass.',
      'See how many friends have done it too.',
    ],
  },
  {
    name: 'Most Likely To',
    min: 3,
    color: '#ffda56',
    rules: [
      'Read the prompt and pick the friend who fits it best.',
      'You can’t pick yourself. Tap Lock vote or pass.',
      'See who got the most votes. Ties count too!',
    ],
  },
  {
    name: 'Would You Rather',
    min: 2,
    color: '#bba1ff',
    rules: [
      'Read both options and pick the one you’d rather do.',
      'Tap Lock answer or pass.',
      'See how the group split between the two choices.',
    ],
  },
  {
    name: 'Anonymous Confessions',
    min: 3,
    color: '#ffaacb',
    rules: [
      'Write one confession without names, or pass.',
      'The group needs at least three confessions to play.',
      'Kalesh shuffles them. The host reveals them one at a time without names.',
    ],
  },
  {
    name: 'The Hot Seat',
    min: 3,
    color: '#ffb961',
    rules: [
      'Take turns in the hot seat. Everyone else sends one anonymous question or passes.',
      'With at least two questions, the seated player reads each one privately.',
      'In the hot seat? Skip it or share it and answer out loud.',
    ],
  },
  {
    name: 'Parallel Minds',
    min: 2,
    color: '#8ecfff',
    description: 'Write a short answer. Score one point for each friend who writes the same thing.',
  },
  {
    name: 'Surprise me',
    min: 2,
    color: '#e1d8fa',
    description: 'Pick a random game that fits your group.',
  },
  {
    name: 'Word Grid',
    min: 2,
    color: '#93dfba',
    rules: [
      'Take turns placing one letter in any empty square. Letters stay put.',
      'Score the longest word of 2+ letters through your tile in each direction, across and down.',
      'Each word scores once, one point per letter. Highest score wins when the board fills.',
    ],
  },
  {
    name: 'Two Truths and a Lie',
    min: 2,
    color: '#8ecfff',
    rules: [
      'Everyone has two minutes to write two true things about themselves and one lie.',
      'We shuffle each person’s statements. Everyone else picks the lie before the timer runs out.',
      'Each correct guess earns one point. See the answers together, then move to the next player.',
    ],
  },
] as const

export const wordGrid = 8
export const twoTruths = 9
export function liveGame(i: number | null) {
  return i === truth || playable(i) || cardGame(i) || i === wordGrid || i === twoTruths
}
export const gridSizes = [8, 12, 16, 20]
export const defaultGridSize = 16
export interface GridPlayer {
  id: string
  name: string
  score: number
  color: number
}
export interface GridClaim {
  by: number
  index: number
  lines: number[][]
}
export interface GridReview {
  id: string
  kind: 'add' | 'remove' | 'appeal'
  word: string
  by: number
  tiles: number[]
  voters: number[]
  yes: number[]
  no: number[]
  deadline: number
}
export interface GridWord {
  word: string
  by: number
  tiles?: number[]
  decision?: 'approved' | 'removed' | 'kept' | 'restored' | 'denied'
}
export const scoreRemoved = (entry: GridWord) =>
  entry.decision === 'removed' || entry.decision === 'denied'

// Longest first, then left to right or top to bottom, always through the new tile.
export function* wordWindows(grid: GridState, tiles: number[], index: number) {
  const line = tiles.map((i) => grid.cells[i]!.letter).join('')
  const pivot = tiles.indexOf(index)
  for (let length = line.length; length >= 2; length--) {
    const left = Math.max(0, pivot - length + 1)
    const right = Math.min(pivot, line.length - length)
    for (let from = left; from <= right; from++) {
      yield { word: line.slice(from, from + length), tiles: tiles.slice(from, from + length) }
    }
  }
}

export function claimWord(grid: GridState, claim: GridClaim, selected: number[]) {
  if (selected.length < 2 || selected.length > grid.size || !selected.includes(claim.index)) return
  const tiles = [...selected].sort((a, b) => a - b)
  for (const line of claim.lines) {
    const start = line.indexOf(tiles[0])
    if (start < 0 || !tiles.every((tile, i) => line[start + i] === tile)) continue
    return { tiles, word: tiles.map((i) => grid.cells[i]!.letter).join('') }
  }
}
export const votesNeeded = (review: GridReview) => Math.floor(review.voters.length / 2) + 1
export interface GridState {
  id: string
  size: number
  players: GridPlayer[]
  cells: ({ letter: string; by: number } | null)[]
  current: number
  winners?: number[]
  moves: number
  words: GridWord[]
  claims?: GridClaim[]
  reviews?: GridReview[]
  verdict?: string
  finalists?: number[]
  last?: { index: number; scored: string[]; repeats: string[] }
}

export const capacity = 12
export const codePattern = /^[A-HJ-NP-Z2-9]{6}$/
export interface Player {
  id: string
  name: string
  avatar: number
  online: boolean
  ready: boolean
}
export interface Lobby {
  code: string
  me: string
  host: string
  players: Player[]
  locked: boolean
  game: number | null
  mode?: Mode
  settings?: Settings
  personal?: {
    preferences?: Preferences
    requests: string[]
    confirmed: boolean
    waiting: number
  }
  cards?: CardView
  truths?: TruthsView
  guessSeconds?: number
  gridSize?: number
  grid?: GridState
  reviewTime?: number
  turn?: TurnView
  round?: RoundView
  interrupted?: boolean
}
export const confessions = 4
export const hotSeat = 5
export type CardGame = typeof confessions | typeof hotSeat
export const cardGame = (game: number | null): game is CardGame =>
  game === confessions || game === hotSeat
export const cardSeconds = 60
export const cardLimit = 140
export type CardEnding = 'complete' | 'insufficient' | 'ended' | 'expired' | 'departed'
export interface CardView {
  id: string
  number: number
  rounds: number
  phase: 'collect' | 'review' | 'reveal' | 'done'
  deadline: number
  now: number
  chair?: Nominee
  participating: boolean
  submitted: boolean
  text?: string
  ending?: CardEnding
}
export const truth = 0
export const genres = ['Fun', 'Spicy', 'Deep'] as const
export const levels = ['Easy', 'Medium', 'Hard'] as const
export type Genre = (typeof genres)[number]
export type Level = (typeof levels)[number]
export type Place = 'together' | 'call'
export type Kind = 'truth' | 'dare'
export type Settings = {
  genre: Genre
  level: Level
  place?: Place
  advanced?: boolean
  custom?: boolean
}
export type Preferences = {
  gender: 'man' | 'woman' | 'other' | 'skip'
  relationship: 'single' | 'here' | 'away' | 'private'
  partner?: string
}
export const friendly: Preferences = {
  gender: 'skip',
  relationship: 'private',
}
export function matchStyle(p?: Preferences) {
  // Keep previously saved friendly choices in existing rooms until the player saves again.
  if (!p || ('comfort' in p && p.comfort === 'friendly')) return 'friendly'
  if (p.relationship === 'here' && p.partner) return 'partner'
  if (p.relationship === 'single' && (p.gender === 'man' || p.gender === 'woman')) return 'open'
  return 'friendly'
}
export const groupName = (n: number) => (n <= 2 ? 'Duo' : n === 3 ? 'Trio' : n <= 6 ? 'Crew' : 'Party')
export const privateSetup = (s?: Settings) => !!s?.advanced && s.genre === 'Spicy' && !!s.custom
export const defaults: Settings = { genre: 'Fun', level: 'Easy' }
export const spinMs = 3200
export const promptLimit = 200
export interface TurnView {
  id: string
  phase: 'ready' | 'spinning' | 'choose' | 'ask' | 'review' | 'prompt' | 'done'
  players: Nominee[]
  selected?: string
  asker?: string
  suggestion?: string
  fromAngle?: number
  angle?: number
  nextSpinAt?: number
  kind?: Kind
  prompt?: string
  skipped?: boolean
  number: number
  rounds: number
  completed: number
  stopsAt: number
  now: number
}
export const never = 1
export const mostLikely = 2
export const rather = 3
export type Playable = typeof never | typeof mostLikely | typeof rather
export function playable(game: number | null): game is Playable {
  return game === never || game === mostLikely || game === rather
}
export type Mode = 'classic' | 'anonymous'
export type Options = [string, string]
export const sides = ['a', 'b'] as const
export type Side = (typeof sides)[number]
export const roundOptions = [3, 5, 10]
export const voteSeconds = 30
export type Nominee = Pick<Player, 'id' | 'name' | 'avatar'>
export const writingSeconds = 120
export const guessOptions = [30, 60, 120]
export const defaultGuessSeconds = guessOptions[0]
export const guessLabel = (seconds: number) =>
  seconds < 60 ? seconds + ' sec' : seconds / 60 + ' min'
export const statementLimit = 100
export interface TruthsView {
  id: string
  phase: 'write' | 'guess' | 'reveal' | 'done'
  now: number
  deadline: number
  players: string[]
  number: number
  total: number
  submitted: boolean
  responses: number
  author?: string
  statements?: string[]
  guess?: number
  lie?: number
  counts?: number[]
  scores?: { id: string; score: number }[]
}
export interface Highlight {
  number: number
  prompt: string
  winners: string[]
  split?: { options: Options; counts: [number, number] }
}
export interface RoundView {
  id: string
  number: number
  rounds: number
  phase: 'voting' | 'paused' | 'reveal' | 'recap'
  prompt: string
  nominees: Nominee[]
  submitted: boolean
  responses: number
  now: number
  deadline: number
  counts?: Record<string, number>
  options?: Options
  groups?: Record<string, string[]>
  highlights?: Highlight[]
}
export type Action =
  | 'guessSeconds'
  | 'submitStatements'
  | 'guessLie'
  | 'approvePrompt'
  | 'rejectPrompt'
  | 'preferences'
  | 'declinePair'
  | 'optOut'
  | 'appealWord'
  | 'claimWord'
  | 'challengeWord'
  | 'reviewVote'
  | 'gridSize'
  | 'place'
  | 'submitCard'
  | 'shareCard'
  | 'discardCard'
  | 'endTurn'
  | 'settings'
  | 'spin'
  | 'choose'
  | 'suggest'
  | 'sendPrompt'
  | 'finish'
  | 'pass'
  | 'lock'
  | 'unlock'
  | 'transfer'
  | 'remove'
  | 'select'
  | 'mode'
  | 'ready'
  | 'leave'
  | 'start'
  | 'vote'
  | 'next'
  | 'end'
  | 'replay'
