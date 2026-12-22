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
  for (const [name, avatar] of [
    ['Mira', 'Mint frown'],
    ['Neel', 'Sunny laugh'],
  ]) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
    await p.goto(host.url())
    await p.getByLabel('Nickname').fill(name)
    await click(p, avatar)
    await click(p, 'Join room')
    await expect(host.locator('.person').filter({ hasText: name })).toContainText('In lobby')
    pages.push(p)
  }
  return { current, pages }
}

test('all settings have distinct prompts and enough questions for a full voting game', () => {
  for (const g of genres)
    for (const l of levels) {
      for (const v of Object.values(packs[g][l]))
        expect(new Set(v.map((item) => JSON.stringify(item))).size).toBeGreaterThanOrEqual(10)
      for (const k of ['truth', 'dare'] as const) {
        const pack = prompts[g][l]
        expect(new Set([...pack.call[k], ...pack.together[k]]).size).toBe(10)
      }
    }
})

test('truth wheel rotates, enforces turns, persists prompts and draws without repeats', async ({
  page: host,
  browser,
}, info) => {
  test.setTimeout(65000)
  await host.emulateMedia({ reducedMotion: 'no-preference' })
  const { current, pages } = await prepare(host, browser, 'Truth or Dare')
  await expect(button(host, 'Start game')).toBeDisabled()
  await expect(host.locator('.modePicker')).toHaveCount(0)
  expect(await action(host, 'start', undefined, 3)).toBe(400)
  await click(host, 'On a call')
  await click(host, 'Spicy')
  await click(host, 'Hard')
  await expect(pages[1].locator('.pack')).toContainText('On a call')
  await host.screenshot({ path: info.outputPath('setup.png') })
  await click(host, 'Start game')
  await expect(button(host, 'Spin the wheel')).toBeVisible()
  await host.screenshot({ path: info.outputPath('wheel.png') })
  const winners = new Set<string>()
  for (let i = 0; i < 3; i++) {
    await click(host, i === 0 ? 'Spin the wheel' : 'Spin again')
    await expect(host.locator('.rotor.spinning')).toBeVisible()
    const spin = current().turn!
    expect(spin.phase).toBe('spinning')
    expect(await action(host, 'spin', spin.id)).toBe(409)
    expect(await action(host, 'settings', spin.id, { genre: 'Fun', level: 'Easy' })).toBe(409)
    const before = await host.locator('.rotor').evaluate((e) => getComputedStyle(e).transform)
    await expect
      .poll(() => host.locator('.rotor').evaluate((e) => getComputedStyle(e).transform))
      .not.toBe(before)
    await expect(host.locator('.picked')).toBeVisible({ timeout: 9000 })
    const winner = spin.players.findIndex((p) => p.id === spin.selected)
    const actor = pages[winner]
    const other = pages[(winner + 1) % 3]
    winners.add(spin.selected!)
    for (const p of pages) {
      await expect(p.locator('.picked')).toHaveText(spin.players[winner].name)
      const delta = await p
        .locator('.rotor text')
        .nth(winner)
        .evaluate((e) => {
          const b = e.getBoundingClientRect(),
            wheel = e.closest('.wheel')!.getBoundingClientRect()
          return [
            Math.abs(b.left + b.width / 2 - wheel.left - wheel.width / 2),
            (b.top - wheel.top) / wheel.height,
          ]
        })
      expect(delta[0]).toBeLessThan(4)
      expect(delta[1]).toBeLessThan(0.25)
    }
    await expect(button(other, 'Truth')).toHaveCount(0)
    expect(await action(other, 'choose', spin.id, 'truth')).toBe(403)
    if (i === 2) {
      await click(actor, 'Pass')
      break
    }
    const kind = i === 0 ? 'truth' : 'dare'
    await click(actor, i === 0 ? 'Truth' : 'Dare')
    await expect(host.locator('.turnPrompt')).toBeVisible()
    const q = await host.locator('.turnPrompt').innerText()
    expect(prompts.Spicy.Hard.call[kind]).toContain(q)
    await expect(other.locator('.turnPrompt')).toHaveText(q)
    if (i === 0) {
      await actor.reload()
      await expect(actor.locator('.turnPrompt')).toHaveText(q)
      await pages[1].screenshot({ path: info.outputPath('phone.png'), fullPage: true })
      await host.screenshot({ path: info.outputPath('turn.png'), fullPage: true })
    }
    await click(actor, 'Done')
  }
  expect(winners.size).toBe(3)
  await expect(host.getByText('2 completed · 1 passed')).toBeVisible()
  await click(host, 'Play again')
  await expect(button(host, 'Spin the wheel')).toBeVisible()
  await click(host, 'End game')
  await click(host, 'Return to lobby')
  await expect(pages[1].locator('.gameCard')).toHaveCount(6)
  await Promise.all(pages.slice(1).map((p) => p.close()))
})

test('together mode uses in-room dares and lets the selected player pass', async ({
  page: host,
  browser,
}) => {
  const { pages, current } = await prepare(host, browser, 'Truth or Dare')
  await click(host, 'Sitting together')
  await click(host, 'Deep')
  await click(host, 'Medium')
  await click(host, 'Start game')
  await click(host, 'Spin the wheel')
  await expect(host.locator('.picked')).toBeVisible({ timeout: 9000 })
  const turn = current().turn!
  const actor = pages[turn.players.findIndex((p) => p.id === turn.selected)]
  await click(actor, 'Dare')
  await expect(host.locator('.turnPrompt')).toBeVisible()
  expect(prompts.Deep.Medium.together.dare).toContain(await host.locator('.turnPrompt').innerText())
  await click(actor, 'Pass')
  await expect(host.getByText('Turn passed!')).toBeVisible()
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
