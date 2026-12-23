import duo from '../question-packs/duo.json' with { type: 'json' }
import trio from '../question-packs/trio.json' with { type: 'json' }
import crew from '../question-packs/crew.json' with { type: 'json' }
import party from '../question-packs/party.json' with { type: 'json' }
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

// The two blanks always refer to the two matched players on the bottle.
// Single-person prompts never assume that two singles have dated.
const single = {
  Easy: [
    'If {player} and {match} got stuck in an escape room for an hour, what would happen first?',
    'How would you react if {match} asked you out for chai?',
    'If {player} and {match} starred in a rom-com, what would the title be?',
  ],
  Medium: [
    'If {player} and {match} started dating, what would they argue about every day?',
    'Would you mind if {match} asked you out in front of the group? How would you reply?',
    'How would this group react if {player} and {match} suddenly started dating?',
    'If {match} asked you out on a date, what would your exact reply be?',
  ],
  Hard: [
    'If {match} confessed a crush on you, would you go on a date together? Why or why not?',
    'At a party, would {player} or {match} be more likely to ask for a first kiss? This is just a hypothetical.',
    'What would make you say yes to a second date with {match}?',
    'If your friends bet ₹2,000 that you and {match} would kiss, how would you respond? No action needed.',
  ],
}
const couple = {
  Easy: [
    'What did you first notice about {match}?',
    'If {player} and {match} were locked in a room for an hour, who would find a way out first?',
    'Which little habit of {match} makes you smile?',
  ],
  Medium: [
    'What silly thing do {player} and {match} keep disagreeing about?',
    'When did {match} last surprise you with a date?',
    'What would the group be most surprised to learn about your first date with {match}?',
  ],
  Hard: [
    'When was the last time {match} kissed you, if you feel like sharing?',
    'What’s one thing you want to tell {match} but never quite find the words for?',
    'What would you tell {match} is your biggest turn-on and biggest turn-off?',
  ],
}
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
const dares = {
  Easy: [
    'Give {match} a compliment as if you were announcing a cricket final.',
    'Pitch a chai date to {match} in exactly five words.',
  ],
  Medium: [
    'Invite {match} on a fictional date using three words chosen by the group.',
    'Make up a movie trailer starring {player} and {match} on a date gone hilariously wrong.',
  ],
  Hard: [
    'Perform both sides of a dramatic rom-com confession between {player} and {match}.',
    'Make up a four-line love song for {match} using a ridiculous rhyme.',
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
    const names =
      kind === 'truth'
        ? (relationship === 'couple' ? couple : single)[level]
        : [
            ...dares[level],
            place === 'call'
              ? 'Perform a ten-second voice note inviting {match} to a surprise date.'
              : 'Use an object in the room as a prop to pitch a dream date to {match}.',
            ...(relationship === 'couple'
              ? ['Recreate the first conversation you had with {match}, playing both parts.']
              : []),
          ]
    const personalized = names.map((t) =>
      t.replace(/\{(player|match)\}/g, (_, key) => (key === 'player' ? b.name : a.name)),
    )
    const extra = kind === 'truth' ? [...personal[level]] : []
    if (
      relationship === 'single' &&
      online.every((p) => matchStyle(p.preferences) === 'open' && canMatch(online, p))
    ) {
      const group = pack(online.length, settings)
      const prompts = kind === 'truth' ? group.truth : [...group.dare.either, ...group.dare[place]]
      extra.push(...prompts.map((t) => fill(t, online.length)))
    }
    return { primary: personalized, extra, key: relationship }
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

// One shared ballot. No names or private preferences are sent to voters.
export function advancedBallot(game: Playable, settings: Settings, seats: Member[]) {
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
  return { genre, pairs, texts }
}
