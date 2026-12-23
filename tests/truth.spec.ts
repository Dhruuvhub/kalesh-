import { createTurn, spin, reconcileTurn, playerAction } from '../worker/turns'
import { test, expect, type Page, type Browser } from '@playwright/test'
import type { Lobby } from '../src/shared'
import prompts from '../worker/truth-prompts.json' with { type: 'json' }
import { packs } from '../worker/choices'
import { genres, levels } from '../src/shared'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => button(p, name).click()
function watch(p: Page) {
  const frames: Lobby[] = []
  p.on('websocket', (ws) =>
    ws.on('framereceived', ({ payload }) => {
      if (typeof payload === 'string' && payload.startsWith('{')) frames.push(JSON.parse(payload))
    }),
  )
  return () => frames.at(-1)!
}
async function action(page: Page, action: string, roundId?: string, value?: unknown) {
  return page.evaluate(
    async (data) =>
      (
        await fetch('/api/rooms/' + location.pathname.split('/').pop() + '/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        })
      ).status,
    { action, roundId, value },
  )
}
async function prepare(host: Page, browser: Browser, name: string) {
  const current = watch(host)
  await host.goto('/create')
  await host.getByLabel('Nickname').fill('Dhruv')
  await click(host, 'Create room')
  await host.locator('.tile').filter({ hasText: name }).click()
  await click(host, 'Pick for the room')
  await click(host, '3')
  const pages = [host]
  const snapshots = [current]
  for (const [name, avatar] of [
    ['Mira', 'Mint frown'],
    ['Neel', 'Sunny laugh'],
  ]) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
    snapshots.push(watch(p))
    await p.goto(host.url())
    await p.getByLabel('Nickname').fill(name)
    await click(p, avatar)
    await click(p, 'Join room')
    await expect(host.locator('.person').filter({ hasText: name })).toContainText('In lobby')
    pages.push(p)
  }
  return { current, pages, snapshots }
}

test('all settings have distinct prompts and enough questions for a full voting game', () => {
  for (const g of genres)
    for (const l of levels) {
      for (const v of Object.values(packs[g][l]))
        expect(new Set(v.map((item) => JSON.stringify(item))).size).toBeGreaterThanOrEqual(10)
      for (const k of ['truth', 'dare'] as const) {
        const pack = prompts[g][l]
        for (const deck of [pack.call[k], pack.together[k]]) {
          expect(new Set(deck).size).toBe(deck.length)
          expect(deck.length).toBeGreaterThanOrEqual(2)
        }
      }
    }
})

test('every directed pair occurs once per cycle for groups of 2 through 12', () => {
  for (let n = 2; n <= 12; n++) {
    const seats = Array.from({ length: n }, (_, i) => ({
      id: String(i),
      name: 'Seat ' + i,
      avatar: 0,
      connection: 'yes',
    }))
    const count = n * (n - 1)
    let turn = createTurn(seats, 5)
    let last = ''
    let now = 0
    for (let cycle = 0; cycle < 2; cycle++) {
      const seen = new Set<string>()
      for (let i = 0; i < count; i++) {
        if (turn.number === turn.rounds) turn = createTurn(seats, 5, turn)
        if (turn.phase === 'ready') expect(spin(turn, seats, now)).toBeUndefined()
        else {
          now = turn.nextSpinAt!
          reconcileTurn(turn, seats, now)
        }
        expect(turn.phase).toBe('spinning')
        expect(turn.asker).not.toBe(turn.selected)
        const pair = turn.asker + '>' + turn.selected
        expect(pair).not.toBe(last)
        last = pair
        seen.add(pair)
        now = turn.stopsAt
        reconcileTurn(turn, seats, now)
        playerAction(turn, 'pass', undefined, now)
      }
      expect(seen.size).toBe(count)
    }
  }
})

test('a disconnected asker can return, and a departed asker releases the turn', () => {
  const seats = ['A', 'B', 'C'].map((id) => ({
    id,
    name: id,
    avatar: 0,
    connection: 'online' as string | null,
  }))
  const turn = createTurn(seats, 3)
  spin(turn, seats, 0)
  reconcileTurn(turn, seats, turn.stopsAt)
  playerAction(turn, 'choose', 'dare', turn.stopsAt)
  const asker = seats.find((p) => p.id === turn.asker)!
  asker.connection = null
  reconcileTurn(turn, seats, turn.stopsAt)
  expect(turn.phase).toBe('ask')
  asker.connection = 'back'
  reconcileTurn(turn, seats, turn.stopsAt)
  expect(turn.asker).toBe(asker.id)
  const remaining = seats.filter((p) => p !== asker)
  reconcileTurn(turn, remaining, turn.stopsAt)
  expect(turn.skipped).toBe(true)
  reconcileTurn(turn, remaining, turn.nextSpinAt!)
  expect(turn.phase).toBe('spinning')
  expect([turn.asker, turn.selected]).not.toContain(asker.id)
})

test('bottle assigns opposite roles, keeps suggestions private and spins again', async ({
  page: host,
  browser,
}, info) => {
  test.setTimeout(65000)
  await host.emulateMedia({ reducedMotion: 'no-preference' })
  const { current, pages, snapshots } = await prepare(host, browser, 'Truth or Dare')
  await expect(button(host, 'Start game')).toBeDisabled()
  await expect(host.locator('.modePicker')).toHaveCount(0)
  expect(await action(host, 'start', undefined, 3)).toBe(400)
  await click(host, 'On a call')
  await click(host, 'Spicy')
  await click(host, 'Hard')
  await expect(pages[1].locator('.pack')).toContainText('On a call')
  await click(host, 'Start game')
  await click(host, 'Spin the bottle')
  const seen = new Set<string>()
  for (let i = 0; i < 3; i++) {
    await expect(host.locator('.bottle.spinning')).toBeVisible({ timeout: 8000 })
    const turn = current().turn!
    expect(await action(host, 'spin', turn.id)).toBe(409)
    expect(await action(host, 'settings', turn.id, { genre: 'Fun', level: 'Easy' })).toBe(409)
    const before = await host.locator('.bottle').evaluate((el) => getComputedStyle(el).transform)
    await expect
      .poll(() => host.locator('.bottle').evaluate((el) => getComputedStyle(el).transform))
      .not.toBe(before)
    await expect(host.locator('.pair')).toBeVisible({ timeout: 9000 })
    const player = pages[turn.players.findIndex((p) => p.id === turn.selected)]
    const asker = pages[turn.players.findIndex((p) => p.id === turn.asker)]
    const viewer = pages.find((p) => p !== player && p !== asker)!
    seen.add(turn.asker + '>' + turn.selected)
    for (const p of pages) {
      await expect(p.locator('.pair strong')).toHaveText(
        [turn.asker, turn.selected].map((id) => turn.players.find((s) => s.id === id)!.name),
      )
      for (const role of ['asker', 'player']) {
        const alignment = await p.locator('.bottleTable').evaluate((el, role) => {
          const origin = el.getBoundingClientRect()
          function angle(node: Element) {
            const b = node.getBoundingClientRect()
            return Math.atan2(
              b.y + b.height / 2 - origin.y - origin.height / 2,
              b.x + b.width / 2 - origin.x - origin.width / 2,
            )
          }
          return Math.cos(
            angle(el.querySelector('[data-end="' + role + '"]')!) -
              angle(el.querySelector('[data-role="' + role + '"]')!),
          )
        }, role)
        expect(alignment).toBeGreaterThan(0.98)
      }
    }
    await expect(button(asker, 'Truth')).toHaveCount(0)
    expect(await action(asker, 'choose', turn.id, 'truth')).toBe(403)
    expect(await action(asker, 'sendPrompt', turn.id, 'too soon')).toBe(409)
    if (i === 2) {
      await click(player, 'Pass')
      break
    }
    const kind = i === 0 ? 'truth' : 'dare'
    const noun = i === 0 ? 'question' : 'dare'
    await click(player, i === 0 ? 'Truth' : 'Dare')
    await expect(asker.locator('textarea')).toBeVisible()
    expect(await action(viewer, 'suggest', turn.id)).toBe(403)
    expect(await action(player, 'sendPrompt', turn.id, 'No')).toBe(403)
    expect(await action(player, 'finish', turn.id)).toBe(409)
    expect(await action(asker, 'sendPrompt', turn.id, '   ')).toBe(409)
    expect(await action(asker, 'sendPrompt', turn.id, 'x'.repeat(201))).toBe(409)
    const draft = 'Do a penguin walk!'
    await asker.locator('textarea').fill(draft)
    await click(asker, 'Suggest a ' + noun)
    const preview = asker.locator('blockquote')
    const first = await preview.innerText()
    expect(prompts.Spicy.Hard.call[kind]).toContain(first)
    await click(asker, 'Try another')
    await expect(preview).not.toHaveText(first)
    const second = await preview.innerText()
    expect(prompts.Spicy.Hard.call[kind]).toContain(second)
    for (const p of [player, viewer]) {
      await expect(p.locator('blockquote,textarea,.turnPrompt')).toHaveCount(0)
      const state = snapshots[pages.indexOf(p)]().turn!
      expect(state.phase).toBe('ask')
      expect(state).not.toHaveProperty('suggestion')
      expect(state).not.toHaveProperty('prompt')
      expect(state).not.toHaveProperty('usedPairs')
    }
    if (i === 0) {
      await asker.reload()
      await expect(preview).toHaveText(second)
      await host.screenshot({ path: info.outputPath('bottle.png'), fullPage: true })
      await pages[1].screenshot({ path: info.outputPath('phone.png'), fullPage: true })
    } else {
      await click(asker, 'Write my own')
      await expect(asker.locator('textarea')).toHaveValue(draft)
    }
    await click(asker, 'Send ' + noun)
    for (const p of pages) await expect(p.locator('.turnPrompt')).toHaveText(i === 0 ? second : draft)
    expect(await action(asker, 'finish', turn.id)).toBe(403)
    await click(player, 'Done')
  }
  expect(seen.size).toBe(3)
  await expect(host.getByText('2 completed · 1 passed')).toBeVisible()
  await click(host, 'Play again')
  await expect(button(host, 'Spin the bottle')).toBeVisible()
  await click(host, 'End game')
  await click(host, 'Return to lobby')
  await expect(pages[1].locator('.gameCard')).toHaveCount(7)
  await Promise.all(pages.slice(1).map((p) => p.close()))
})

test('together mode offers matching dares and supports custom questions and passing', async ({
  page: host,
  browser,
}) => {
  const { pages, current } = await prepare(host, browser, 'Truth or Dare')
  await click(pages[2], 'Leave')
  await click(pages[2], 'Leave room')
  await expect(host.locator('.person')).toHaveCount(2)
  await click(host, 'Sitting together')
  await click(host, 'Deep')
  await click(host, 'Medium')
  await click(host, 'Start game')
  await click(host, 'Spin the bottle')
  await expect(host.locator('.pair')).toBeVisible({ timeout: 9000 })
  const turn = current().turn!
  const actor = pages[turn.players.findIndex((p) => p.id === turn.selected)]
  const asker = pages[turn.players.findIndex((p) => p.id === turn.asker)]
  await click(actor, 'Dare')
  await click(asker, 'Suggest a dare')
  await expect(asker.locator('blockquote')).toBeVisible()
  await click(asker, 'Send dare')
  await expect(host.locator('.turnPrompt')).toBeVisible()
  expect(prompts.Deep.Medium.together.dare).toContain(await host.locator('.turnPrompt').innerText())
  await click(actor, 'Pass')
  await expect(host.getByText('Turn passed!')).toBeVisible()
  await expect(button(asker, 'Truth')).toBeVisible({ timeout: 10000 })
  expect(await action(actor, 'sendPrompt', turn.id, 'stale')).toBe(409)
  await click(asker, 'Truth')
  await actor.getByLabel('Your question').fill('What is your secret talent?')
  const submit = button(actor, 'Send question')
  await expect(submit).toBeEnabled()
  if (actor === host) await submit.click()
  else await submit.tap()
  await expect(asker.locator('.turnPrompt')).toHaveText('What is your secret talent?')
  await Promise.all(pages.slice(1).map((p) => p.close()))
})

for (const game of ['Would You Rather', 'Most Likely To']) {
  test(
    game + ' supports switching privacy and difficulty before starting',
    async ({ page: host, browser }) => {
      const { pages, current } = await prepare(host, browser, game)
      const named = game === 'Most Likely To'
      const privacy = host.getByRole('switch', { name: 'Show names at reveal' })
      await privacy.click()
      await expect(privacy).toHaveAttribute('aria-checked', String(named))
      await click(host, 'Deep')
      await click(host, 'Hard')
      await click(host, 'Start game')
      await expect(host.locator('.question')).toBeVisible()
      const round = current().round!
      if (named) expect(packs.Deep.Hard.likely).toContain(round.prompt)
      else expect(packs.Deep.Hard.rather).toContainEqual(round.options)
      for (const p of pages) {
        const controls = p.locator(named ? '.options button' : '.sides button')
        await controls.first().click()
        await click(p, named ? 'Lock vote' : 'Lock answer')
      }
      await expect(host.locator(named ? '.reveal' : '.choiceReveal')).toBeVisible()
      if (named) {
        expect(current().round?.groups).toBeDefined()
        await expect(host.locator('.voters span')).toHaveCount(3)
      } else {
        expect(current().round?.groups).toBeUndefined()
        await expect(host.locator('.team')).toHaveCount(0)
      }
      await Promise.all(pages.slice(1).map((p) => p.close()))
    },
  )
}
