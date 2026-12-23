import { friendly, matchStyle, type Preferences, type Nominee, type Lobby } from '../src/shared'

export type Member = Nominee & { connection: string | null; preferences?: Preferences }
function mutual(a: Member, b: Member) {
  return (
    a.id !== b.id &&
    a.preferences?.relationship === 'here' &&
    b.preferences?.relationship === 'here' &&
    a.preferences.partner === b.id &&
    b.preferences.partner === a.id
  )
}

export function personalView(seats: Member[], me: string): Lobby['personal'] {
  const mine = seats.find((p) => p.id === me)!
  return {
    preferences: mine.preferences,
    requests: seats.filter((p) => p.preferences?.partner === me && !mutual(mine, p)).map((p) => p.id),
    confirmed: seats.some((p) => mutual(mine, p)),
    waiting: seats.filter((p) => p.connection && !p.preferences).length,
  }
}

export function setPreferences(seats: Member[], me: Member, value: unknown) {
  if (!value || typeof value !== 'object') return 'Check your preferences.'
  const { gender, relationship, partner } = value as Preferences
  if (
    !['man', 'woman', 'skip', 'other'].includes(gender) ||
    !['here', 'away', 'private', 'single'].includes(relationship)
  )
    return 'Check your preferences.'
  if (relationship === 'here') {
    if (!partner || !seats.some((p) => p.id === partner && p.id !== me.id && p.connection))
      return 'Select another connected player.'
  } else if (partner !== undefined) return 'Check your partner selection.'
  for (const p of seats) if (mutual(p, me) && partner !== p.id) p.preferences = { ...friendly }
  me.preferences =
    'comfort' in value && value.comfort === 'friendly'
      ? { ...friendly }
      : { gender, relationship, partner }
}
export function decline(seats: Member[], me: Member, id: unknown) {
  const requester = seats.find((p) => p.id === id && p.preferences?.partner === me.id)
  if (!requester || mutual(me, requester)) return 'That request has ended.'
  requester.preferences = { ...friendly }
}
export function withdraw(seats: Member[], me: Member) {
  for (const p of seats) if (p.preferences?.partner === me.id) p.preferences = { ...friendly }
  me.preferences = { ...friendly }
}

export function pairing(a: Member, b: Member) {
  const x = a.preferences,
    y = b.preferences
  if (a.id === b.id || !a.connection || !b.connection || !x || !y) return
  const style = matchStyle(x)
  if (style !== matchStyle(y)) return
  if (style === 'partner' && mutual(a, b)) return 'couple'
  if (style === 'open' && x.gender !== y.gender) return 'single'
}
export function canMatch(seats: Member[], player: Member) {
  return seats.some((other) => !!pairing(player, other))
}
