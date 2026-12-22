export const games = [
  {
    name: 'Truth or Dare',
    min: 2,
    color: '#ff9c82',
    description:
      'The bottle picks an asker and a player. The player chooses Truth or Dare. The asker writes a prompt or picks a suggestion.',
  },
  {
    name: 'Never Have I Ever',
    min: 2,
    color: '#84dcca',
    description:
      'Answer “I have” or “I haven’t”. Named shows who picked each answer. Anonymous shows only totals. You can always pass.',
  },
  {
    name: 'Most Likely To',
    min: 3,
    color: '#ffda56',
    description: 'Vote for one friend. Reveal the totals alone or show who voted for whom.',
  },
  {
    name: 'Would You Rather',
    min: 2,
    color: '#bba1ff',
    description: 'Choose between two scenarios. Reveal the split with names or just the percentages.',
  },
  {
    name: 'Anonymous Confessions',
    min: 3,
    color: '#ffaacb',
    description:
      'Send one confession or pass. At least three entries are shuffled and revealed one at a time, without names.',
  },
  {
    name: 'The Hot Seat',
    min: 3,
    color: '#ffb961',
    description:
      'Take turns in the chair. Send anonymous questions. Only the seated player can preview a question, skip it or share it to answer out loud.',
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
] as const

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
  cards?: CardView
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
export type Settings = { genre: Genre; level: Level; place?: Place }
export const defaults: Settings = { genre: 'Fun', level: 'Easy' }
export const spinMs = 3200
export const promptLimit = 200
export interface TurnView {
  id: string
  phase: 'ready' | 'spinning' | 'choose' | 'ask' | 'prompt' | 'done'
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
