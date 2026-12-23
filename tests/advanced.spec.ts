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
import { begin, reconcile, roundView, type Match } from '../worker/rounds'
import { renderNames } from '../src/prompt-template'
import custom from '../question-packs/custom.json' with { type: 'json' }
import { genres, levels, never, rather, mostLikely, type Lobby, type Settings } from '../src/shared'
const spicy: Settings = { advanced: true, custom: true, genre: 'Spicy', level: 'Medium', place: 'call' }
const people = (n: number): Member[] =>
  Array.from({ length: n }, (_, i) => ({
    name: 'Friend' + i,
    id: String(i),
    avatar: 0,
    connection: 'online',
    preferences: {
      gender: i % 2 ? 'woman' : 'man',
      relationship: 'single',
    },
  }))
const couple = (id: string) => ({
  gender: 'skip',
  relationship: 'here',
  partner: id,
})

test('gender and relationship suffice for singles and prior friendly choices stay friendly', () => {
  const seats = people(2)
  const [a, b] = seats
  const single = { gender: 'man', relationship: 'single' }
  expect(setPreferences(seats, a, { ...single, comfort: 'friendly', adult: false })).toBeUndefined()
  expect(pairing(a, b)).toBeUndefined()
  expect(setPreferences(seats, a, single)).toBeUndefined()
  expect(pairing(a, b)).toBe('single')
  expect(pairing(b, a)).toBe('single')
  expect(a.preferences).not.toHaveProperty('adult')
  expect(a.preferences).not.toHaveProperty('comfort')
  for (const gender of ['skip', 'other', 'woman']) {
    expect(setPreferences(seats, a, { ...single, gender })).toBeUndefined()
    expect(pairing(a, b)).toBeUndefined()
  }
})

test('matching is mutual, private and fails closed on pending, declined, absent or withdrawn partners', () => {
  const seats = people(6)
  const [a, b, c, d, e, f] = seats
  expect(pairing(a, c)).toBeUndefined()
  expect(pairing(a, b)).toBe('single')
  expect(setPreferences(seats, a, couple(a.id))).toBeTruthy()
  expect(setPreferences(seats, a, { ...a.preferences, gender: 'invalid' })).toBeTruthy()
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
  expect(setPreferences(seats, e, { gender: 'man', relationship: 'away' })).toBeUndefined()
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
    expect(advancedSuggestions(seats, spicy, t.kind!, a.id, b.id)?.primary).toContain(t.suggestion)
    for (const other of seats.filter((p) => p !== a && p !== b))
      expect(t.suggestion).not.toContain(other.name)
    expect(JSON.stringify(turnView(t, b.id))).not.toContain('preferences')
    expect(turnView(t, b.id).suggestion).toBeUndefined()
    playerAction(t, 'pass', undefined, t.stopsAt)
    if (t.nextSpinAt) reconcileTurn(t, seats, t.nextSpinAt, spicy)
  }
  expect(pairs.size).toBe(10)
  const turns = seats.map((player) => t.usedPairs.filter((p) => p.selected === player.id).length)
  expect(Math.max(...turns) - Math.min(...turns)).toBeLessThanOrEqual(1)
})

test('Custom resolves the bottle roles and only uses the matching audience and setting', () => {
  expect(renderNames('{player} + {match} + {player}', '{match}', '$&')).toBe('{match} + $& + {match}')
  const seats = people(4)
  setPreferences(seats, seats[0], couple('1'))
  setPreferences(seats, seats[1], couple('0'))
  for (const [audience, asker, player] of [
    ['Couples', '0', '1'],
    ['Singles', '2', '3'],
  ] as const) {
    for (const level of levels)
      for (const kind of ['truth', 'dare'] as const)
        for (const place of ['call', 'together'] as const) {
          const deck = custom[audience][level][kind]
          const prompts = [...deck.either, ...deck[place]]
          const result = advancedSuggestions(seats, { ...spicy, level, place }, kind, asker, player)!
          if (prompts.length)
            expect(result.primary).toEqual(
              prompts.map((q) => renderNames(q, 'Friend' + player, 'Friend' + asker)),
            )
        }
  }
  expect(advancedSuggestions(seats, spicy, 'truth', '0', '3')?.key).toBe('Fun')
})

test('one shared vote resolves one eligible pair, keeps metadata private and rotates templates', () => {
  const seats = people(4)
  setPreferences(seats, seats[0], couple('1'))
  setPreferences(seats, seats[1], couple('0'))
  for (const game of [never, rather, mostLikely] as const) {
    const history: Match['history'] = []
    const bag: string[] = []
    const key = game === never ? 'never' : game === rather ? 'rather' : 'likely'
    const templates = new Set(
      (['Couples', 'Singles'] as const).flatMap((audience) =>
        custom[audience].Medium[key].map((v) => JSON.stringify(v)),
      ),
    )
    const rounds = Math.min(templates.size, 10)
    for (let i = 0; i < rounds; i++) {
      const m = begin(game, 'anonymous', spicy, seats, 10, bag, history)
      expect(templates.delete(m.template!)).toBe(true)
      const possible = (['Couples', 'Singles'] as const).flatMap((audience, index) => {
        const entries = custom[audience].Medium[key]
        if (!entries.some((v) => JSON.stringify(v) === m.template)) return []
        const entry = entries.find((v) => JSON.stringify(v) === m.template)!
        const text = typeof entry === 'string' ? entry : entry.join(' or ') + '?'
        const a = seats[index * 2],
          b = seats[index * 2 + 1]
        return [renderNames(text, a.name, b.name), renderNames(text, b.name, a.name)]
      })
      expect(possible).toContain(m.prompt)
      if (game === rather) expect(m.options?.join(' or ') + '?').toBe(m.prompt)
      for (const voter of seats) {
        const view = roundView(m, voter.id)
        expect(view.prompt).toBe(m.prompt)
        expect(view.options).toEqual(m.options)
        expect(JSON.stringify(view)).not.toMatch(/template|preferences|\{match\}|\{player\}/)
      }
      reconcile(m, seats, m.deadline)
      m.phase = 'recap'
      expect(JSON.stringify(roundView(m, '0'))).not.toMatch(/template|preferences|\{match\}|\{player\}/)
    }
    if (!templates.size)
      expect(begin(game, 'anonymous', spicy, seats, 10, bag, history).template).toBeUndefined()
    for (const config of [
      { ...spicy, custom: false },
      { ...spicy, advanced: false },
    ])
      expect(begin(game, 'anonymous', config, seats, 10, []).template).toBeUndefined()
  }
  withdraw(seats, seats[0])
  expect(begin(never, 'anonymous', spicy, seats, 10, []).template).toBeUndefined()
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
test('Custom is host-only, includes players joining setup and can be reset to friendly', async ({
  page,
  browser,
}) => {
  test.setTimeout(50000)
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } })
  try {
    await page.goto('/create')
    await page.getByLabel('Nickname').fill('Host')
    await click(page, 'Create room')
    await page.locator('.tile').filter({ hasText: 'Would You Rather' }).click()
    await click(page, 'Pick for the room')
    await click(page, 'Advanced')
    await click(page, 'Spicy')
    await click(page, 'Custom')
    await click(page, 'Save details')
    await guest.goto(page.url())
    await guest.getByLabel('Nickname').fill('Guest')
    await click(guest, 'Join room')
    await expect(guest.getByRole('dialog', { name: 'Custom' })).toBeVisible()
    await guest.getByLabel('Gender').selectOption('woman')
    await guest.getByLabel('Relationship').selectOption('single')
    await click(guest, 'Save details')
    await expect(guest.getByText('Open to matching')).toBeVisible()
    await guest.reload()
    await expect(btn(guest, 'Edit details')).toBeVisible()
    await expect(guest.getByRole('dialog')).toHaveCount(0)
    await expect(btn(guest, 'Custom')).toHaveCount(0)
    await expect(btn(guest, 'Play friendly')).toHaveCount(0)
    const status = await guest.evaluate(
      async () =>
        (
          await fetch('/api/rooms/' + location.pathname.split('/').pop() + '/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'settings',
              value: { genre: 'Spicy', level: 'Easy', advanced: true, custom: false },
            }),
          })
        ).status,
    )
    expect(status).toBe(403)
    await expect(btn(page, 'Custom')).toHaveAttribute('aria-pressed', 'true')
    await click(page, 'Play friendly')
    await expect(guest.getByText('Play friendly', { exact: true })).toBeVisible()
    await expect(btn(page, 'Start game')).toBeEnabled()
    await click(page, 'Custom')
    await expect(guest.getByLabel('Gender')).toHaveValue('skip')
    await expect(guest.getByLabel('Relationship')).toHaveValue('private')
    await click(page, 'Close')
    await click(page, 'Play friendly')
    await expect(guest.getByRole('dialog')).toHaveCount(0)
    await click(page, 'Start game')
    await expect(guest.locator('.question')).toBeVisible()
  } finally {
    await guest.close()
  }
})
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
  await expect(btn(page, 'Play friendly')).toHaveAttribute('aria-pressed', 'true')
  await expect(btn(page, 'Start game')).toBeEnabled()
  await click(page, 'Custom')
  await expect(other.getByRole('dialog', { name: 'Custom' })).toBeVisible()
  await page.getByLabel('Gender').selectOption('woman')
  await page.getByLabel('Relationship').selectOption('single')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('combobox')).toHaveCount(2)
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await expect(dialog).not.toContainText('Unchecked')
  await page.screenshot({ path: info.outputPath('singles.png') })
  await click(page, 'Save details')
  await expect(btn(page, 'Start game')).toBeDisabled()
  await expect(page.getByText('Open to matching')).toBeVisible()
  await click(page, 'Edit details')
  await page.getByLabel('Relationship').selectOption('here')
  await page.getByRole('combobox', { name: 'Partner', exact: true }).selectOption({ label: 'Neel' })
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await click(page, 'Send partner request')
  await click(other, 'Review')
  await expect(other.getByRole('dialog').getByRole('checkbox')).toHaveCount(0)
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
  await expect(asker.locator('blockquote')).toBeVisible()
  const templates = custom.Couples.Easy.truth
  const possible = [...templates.either, ...templates.call].map((q) =>
    renderNames(q, player === page ? 'Asha' : 'Neel', asker === page ? 'Asha' : 'Neel'),
  )
  if (possible.length) expect(possible).toContain(await asker.locator('blockquote').textContent())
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
