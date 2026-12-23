import { test, expect, type Page } from '@playwright/test'
import {
  canMatch,
  decline,
  pairing,
  personalView,
  setPreferences,
  withdraw,
  type Member,
} from '../worker/matching'
import { advancedSuggestions, advancedBallot } from '../worker/advanced'
import { createTurn, spin, playerAction, suggest, turnView, reconcileTurn } from '../worker/turns'
import { begin } from '../worker/rounds'
import { genres, levels, never, rather, mostLikely, type Lobby, type Settings } from '../src/shared'
const spicy: Settings = { advanced: true, genre: 'Spicy', level: 'Medium', place: 'call' }
const people = (n: number): Member[] =>
  Array.from({ length: n }, (_, i) => ({
    name: 'Friend' + i,
    id: String(i),
    avatar: 0,
    connection: 'online',
    preferences: {
      gender: i % 2 ? 'woman' : 'man',
      relationship: 'single',
      comfort: 'open',
      adult: true,
    },
  }))
const couple = (id: string) => ({
  gender: 'skip',
  relationship: 'here',
  partner: id,
  comfort: 'partner',
  adult: true,
})

test('matching is mutual, private and fails closed on pending, declined, absent or withdrawn partners', () => {
  const seats = people(6)
  const [a, b, c, d, e, f] = seats
  expect(pairing(a, c)).toBeUndefined()
  expect(pairing(a, b)).toBe('single')
  expect(setPreferences(seats, a, couple(a.id))).toBeTruthy()
  expect(setPreferences(seats, a, { ...a.preferences, adult: false })).toBeTruthy()
  expect(setPreferences(seats, a, couple(b.id))).toBeUndefined()
  expect(pairing(a, b)).toBeUndefined()
  expect(personalView(seats, b.id)?.requests).toEqual([a.id])
  expect(personalView(seats, c.id)?.requests).toEqual([])
  expect(decline(seats, c, a.id)).toBeTruthy()
  expect(decline(seats, b, a.id)).toBeUndefined()
  expect(canMatch(seats, a)).toBeFalsy()
  setPreferences(seats, a, couple(b.id))
  setPreferences(seats, b, couple(a.id))
  expect(pairing(a, b)).toBe('couple')
  expect(pairing(a, d)).toBeUndefined()
  expect(pairing(b, c)).toBeUndefined()
  expect(
    setPreferences(seats, e, { ...e.preferences, relationship: 'away', comfort: 'open' }),
  ).toBeTruthy()
  expect(
    setPreferences(seats, e, {
      ...e.preferences,
      relationship: 'away',
      comfort: 'friendly',
      adult: false,
    }),
  ).toBeUndefined()
  expect(pairing(e, f)).toBeUndefined()
  b.connection = null
  expect(canMatch(seats, a)).toBe(false)
  b.connection = 'back'
  withdraw(seats, b)
  expect(pairing(a, b)).toBeUndefined()
  expect(personalView(seats, a.id)?.confirmed).toBe(false)
})

test('automatic spins always select compatible names, protect couples and keep private data out of the bottle', () => {
  const seats = people(6)
  setPreferences(seats, seats[0], couple('1'))
  setPreferences(seats, seats[1], couple('0'))
  const t = createTurn(seats, 32)
  spin(t, seats, 0, spicy)
  const pairs = new Set()
  for (let i = 0; i < 32; i++) {
    reconcileTurn(t, seats, t.stopsAt, spicy)
    const a = seats[Number(t.asker)],
      b = seats[Number(t.selected)]
    pairs.add(a.id + b.id)
    expect(pairing(a, b)).toBe(a.id === '0' || a.id === '1' ? 'couple' : 'single')
    playerAction(t, 'choose', i % 2 ? 'truth' : 'dare', 0)
    expect(suggest(t, spicy, {}, seats)).toBeUndefined()
    expect(t.suggestion).toContain(a.name)
    expect(JSON.stringify(turnView(t, b.id))).not.toContain('preferences')
    expect(turnView(t, b.id).suggestion).toBeUndefined()
    playerAction(t, 'pass', undefined, t.stopsAt)
    if (t.nextSpinAt) reconcileTurn(t, seats, t.nextSpinAt, spicy)
  }
  expect(pairs.size).toBe(10)
  const turns = seats.map((player) => t.usedPairs.filter((p) => p.selected === player.id).length)
  expect(Math.max(...turns) - Math.min(...turns)).toBeLessThanOrEqual(1)
})

test('all group sizes and difficulties have usable prompts and ten distinct shared votes', () => {
  for (let n = 2; n <= 12; n++) {
    const seats = people(n)
    for (const genre of genres)
      for (const level of levels) {
        const config = { ...spicy, genre, level }
        for (const kind of ['truth', 'dare'] as const)
          for (const place of ['together', 'call'] as const) {
            const deck = advancedSuggestions(seats, { ...config, place }, kind, '0', '1')!
            expect(deck.primary.length).toBeGreaterThan(0)
            for (const q of deck.primary) expect(q.length <= 200 && !/[{}]/.test(q)).toBe(true)
          }
        for (const game of [never, rather, mostLikely] as const) {
          if (game === mostLikely && n === 2) continue
          const bag: string[] = []
          const seen = new Set<string>()
          for (let i = 0; i < 10; i++) {
            const history = Array.from(seen, (prompt, i) => ({
              prompt,
              number: i + 1,
              participants: [],
              winners: [],
            }))
            const m = begin(game, 'anonymous', config, seats, 10, bag, history)
            seen.add(m.prompt)
            if (game === rather && m.options?.length !== 2) throw Error(m.prompt)
            if (/[{}]/.test(m.prompt)) throw Error(m.prompt)
          }
          expect(seen.size).toBe(10)
        }
      }
    withdraw(seats, seats[0])
    expect(advancedBallot(never, spicy, seats).genre).toBe('Fun')
    expect(advancedSuggestions(seats, spicy, 'truth', '0', '1')?.key).toBe('Fun')
  }
})

const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => btn(p, name).click()
test('two devices privately confirm a partner and approve or decline custom prompts', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(65000)
  const other = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const states = new Map<Page, Lobby>()
  for (const p of [page, other])
    p.on('websocket', (s) =>
      s.on('framereceived', ({ payload }) => {
        if (typeof payload === 'string' && payload.startsWith('{')) states.set(p, JSON.parse(payload))
      }),
    )
  await page.goto('/create')
  await page.getByLabel('Nickname').fill('Asha')
  await click(page, 'Create room')
  await page.locator('.tile').filter({ hasText: 'Truth or Dare' }).click()
  await click(page, 'Pick for the room')
  await other.goto(page.url())
  await other.getByLabel('Nickname').fill('Neel')
  await click(other, 'Join room')
  await click(page, 'On a call')
  await click(page, 'Spicy')
  await click(page, 'Advanced')
  await expect(btn(page, 'Start game')).toBeDisabled()
  await click(page, 'My preferences')
  await page.getByLabel('Gender').selectOption('woman')
  await page.getByLabel('Relationship').selectOption('here')
  await page.getByRole('combobox', { name: 'Partner', exact: true }).selectOption({ label: 'Neel' })
  await page.getByRole('checkbox').check()
  await click(page, 'Send partner request')
  await click(other, 'Review')
  await other.getByRole('checkbox').check()
  await other.screenshot({ path: info.outputPath('partner-phone.png') })
  await click(other, 'Confirm partner')
  await expect(page.getByText('Paired with Neel')).toBeVisible()
  expect(JSON.stringify(states.get(other))).not.toContain('woman')
  await page.screenshot({ path: info.outputPath('advanced.png'), fullPage: true })
  await click(page, 'Start game')
  await click(page, 'Spin the bottle')
  await expect(page.locator('.pair')).toBeVisible({ timeout: 9000 })
  const [asker, player] =
    states.get(page)!.turn!.asker === states.get(page)!.me ? [page, other] : [other, page]
  await click(player, 'Truth')
  await click(asker, 'Suggest a question')
  await expect(asker.locator('blockquote')).toContainText(asker === page ? 'Asha' : 'Neel')
  await click(asker, 'Write my own')
  await asker.locator('textarea').fill('Private first try')
  await click(asker, 'Send for approval')
  await expect(player.getByText('Private first try')).toBeVisible()
  await expect(asker.getByText(/reviewing the question privately/)).toBeVisible()
  expect(states.get(asker)!.turn?.prompt).toBeUndefined()
  await click(player, 'Ask for another')
  await asker.locator('textarea').fill('Which snack would you bring?')
  await click(asker, 'Send for approval')
  await player.getByText('Which snack would you bring?').waitFor()
  await player.reload()
  await click(player, 'Share with group')
  await expect(asker.locator('.turnPrompt')).toHaveText('Which snack would you bring?')
  await click(player, 'Switch to friendly')
  await expect(asker.getByText('Turn passed!')).toBeVisible()
  await click(page, 'End game')
  await click(page, 'Return to lobby')
  await expect(page.locator('.gameCard')).toHaveCount(7)
  expect(states.get(page)!.personal).toBeUndefined()
  await other.close()
})
