import duo from '../question-packs/duo.json' with { type: 'json' }
import trio from '../question-packs/trio.json' with { type: 'json' }
import crew from '../question-packs/crew.json' with { type: 'json' }
import party from '../question-packs/party.json' with { type: 'json' }
import custom from '../question-packs/custom.json' with { type: 'json' }
import { renderNames } from '../src/prompt-template'
import {
  matchStyle,
  privateSetup,
  mostLikely,
  never,
  type Kind,
  type Settings,
  type Playable,
  type Options,
} from '../src/shared'
import { pairing, canMatch, type Member } from './matching'

function pack(count: number, settings: Settings) {
  const group = [duo, trio, crew, party].find((p) => p.minPlayers <= count && count <= p.maxPlayers)!
  return group.prompts[settings.genre][settings.level]
}
const fill = (s: string, n: number) =>
  s.replaceAll('{count}', String(n)).replaceAll('{others}', String(n - 1))

const personal = {
  Easy: ['What would your ideal first date look like?', 'What’s your most obvious flirting habit?'],
  Medium: [
    'Where would you most like to share a kiss?',
    'What is one thing you exaggerate to impress someone?',
  ],
  Hard: [
    'How many people have you kissed, if you want to share?',
    'When was your last kiss? Keep the other person’s name private.',
    'What insecurity sometimes gets in the way of dating?',
  ],
}
export function advancedSuggestions(
  seats: Member[],
  settings: Settings,
  kind: Kind,
  asker?: string,
  selected?: string,
) {
  const online = seats.filter((s) => s.connection)
  const a = online.find((p) => p.id === asker),
    b = online.find((p) => p.id === selected)
  if (!a || !b || !settings.place) return
  const relationship = pairing(a, b)
  const { level, place } = settings
  if (privateSetup(settings) && relationship) {
    const deck = custom[relationship === 'couple' ? 'Couples' : 'Singles'][level][kind]
    const personalized = [...deck.either, ...deck[place]].map((t) => renderNames(t, b.name, a.name))
    const extra = kind === 'truth' ? [...personal[level]] : []
    if (
      relationship === 'single' &&
      online.every((p) => matchStyle(p.preferences) === 'open' && canMatch(online, p))
    ) {
      const group = pack(online.length, settings)
      const prompts = kind === 'truth' ? group.truth : [...group.dare.either, ...group.dare[place]]
      extra.push(...prompts.map((t) => fill(t, online.length)))
    }
    if (personalized.length) {
      if (personalized.length === 1 && !extra.length)
        extra.push('Pitch a romantic comedy using only movie titles.')
      return { primary: personalized, extra, key: relationship }
    }
    if (extra.length) return { primary: extra, extra: [], key: relationship }
  }
  const genre = settings.genre === 'Spicy' ? 'Fun' : settings.genre
  const deck = pack(online.length, { ...settings, genre })
  const list = kind === 'truth' ? deck.truth : [...deck.dare.either, ...deck.dare[place]]
  const primary = list.map((s) => fill(s, online.length))
  const extra =
    kind === 'truth'
      ? genre === 'Deep'
        ? [
            'What insecurity would you like to feel more comfortable talking about?',
            'What do you sometimes hide about yourself?',
          ]
        : [
            'Who would you challenge to a pillow fight for ₹200?',
            'What is one harmless thing you tend to lie about?',
          ]
      : [
          'Introduce this group as the cast of a Bollywood comedy.',
          'Give a dramatic speech about the last samosa.',
        ]
  return { primary, extra, key: genre }
}

const likely = {
  Fun: {
    Easy: [
      'Who would order snacks for {count} and forget their own?',
      'Who could convince all {others} friends to wear matching hats?',
      'Who would blink in every group photo?',
    ],
    Medium: [
      'Who would book a trip for {count} on the wrong weekend?',
      'Who could sell the whole group a terrible business idea?',
      'Who would accidentally start a debate between {count} people over chai?',
    ],
    Hard: [
      'Who would perform stand-up for {others} friends with no rehearsal?',
      'Who would take the blame for a prank by all {count} of you?',
      'Who could organise a heist with {others} confused accomplices?',
    ],
  },
  Spicy: {
    Easy: [
      'Who would plan a surprise date with help from {others} friends?',
      'Who would pick the best song for a rom-com entrance?',
    ],
    Medium: [
      'Who would send a crush update to all {others} friends by mistake?',
      'Who would miss a hint even after {others} friends pointed it out?',
    ],
    Hard: [
      'Who would admit a crush in front of all {others} friends?',
      'Who would ignore {others} dating tips and still have a great date?',
    ],
  },
  Deep: {
    Easy: [
      'Who would remember a tiny detail about all {others} friends?',
      'Who would plan a reunion for all {count} of you?',
    ],
    Medium: [
      'Who would check in on each of the {others} after a hard week?',
      'Who would notice the quietest voice in a group of {count}?',
    ],
    Hard: [
      'Who would speak up even if all {others} friends disagreed?',
      'Who would bring all {count} of you back together after an argument?',
    ],
  },
}

type PastQuestion = { prompt: string; template?: string }
type NamedQuestion = { template: string; prompt: string; options?: Options }

// Resolve names once per round. Only the finished question goes to voters.
function namedBallot(
  game: Playable,
  level: Settings['level'],
  online: Member[],
  history: PastQuestion[],
) {
  const matches: Record<keyof typeof custom, [string, string][]> = { Singles: [], Couples: [] }
  for (const player of online) {
    for (const other of online) {
      const relationship = pairing(player, other)
      if (relationship)
        matches[relationship === 'couple' ? 'Couples' : 'Singles'].push([player.name, other.name])
    }
  }
  const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]
  const choices: NamedQuestion[] = []
  for (const audience of ['Singles', 'Couples'] as const) {
    if (!matches[audience].length) continue
    const [player, match] = pick(matches[audience])
    const render = (text: string) => renderNames(text, player, match)
    const pack = custom[audience][level]
    const entries = game === never ? pack.never : game === mostLikely ? pack.likely : pack.rather
    for (const entry of entries) {
      const template = JSON.stringify(entry)
      let options: Options | undefined
      let prompt: string
      if (typeof entry === 'string') prompt = render(entry)
      else {
        options = [render(entry[0]), render(entry[1])]
        if (options[0] === options[1]) continue
        prompt = options.join(' or ') + '?'
      }
      if (!history.some((h) => h.template === template || h.prompt === prompt))
        choices.push({ template, prompt, options })
    }
  }
  return choices.length ? pick(choices) : undefined
}

export function advancedBallot(
  game: Playable,
  settings: Settings,
  seats: Member[],
  history: PastQuestion[] = [],
) {
  const online = seats.filter((p) => p.connection)
  const n = online.length
  const genre =
    settings.genre === 'Spicy' && (!privateSetup(settings) || !online.every((p) => canMatch(online, p)))
      ? 'Fun'
      : settings.genre
  const deck = pack(n, { ...settings, genre })
  const pairs: Options[] = deck.rather.map(([a, b]) => [fill(a, n), fill(b, n)])
  const texts = (game === mostLikely ? likely[genre][settings.level] : deck.never).map((s) => fill(s, n))
  if (genre === 'Spicy' && online.every((p) => matchStyle(p.preferences) === 'partner')) {
    if (game === never)
      texts.unshift(
        'Never have I ever tried to surprise my partner and accidentally spoiled the surprise.',
      )
    pairs.unshift(['Plan a surprise date for your partner', 'Revisit your first date together'])
  }
  const ballot = genre === 'Spicy' ? namedBallot(game, settings.level, online, history) : undefined
  return { genre, pairs, texts, ballot }
}
