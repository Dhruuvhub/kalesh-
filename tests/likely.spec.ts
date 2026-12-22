import { test, expect, type Page, type Browser } from '@playwright/test'
import type { Lobby } from '../src/shared'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => button(p, name).click()

function observe(p: Page) {
  const snapshots: Lobby[] = []
  p.on('websocket', (socket) =>
    socket.on('framereceived', ({ payload }) => {
      if (typeof payload === 'string' && payload.startsWith('{')) snapshots.push(JSON.parse(payload))
    }),
  )
  return snapshots
}

async function friend(browser: Browser, host: Page, name: string, face: string) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await p.goto(host.url())
  await p.getByLabel('Nickname').fill(name)
  await click(p, face)
  await click(p, 'Join room')
  await expect(host.locator('.person').filter({ hasText: name })).toContainText('In lobby')
  return p
}

async function start(browser: Browser, host: Page) {
  const frames = observe(host)
  await host.goto('/create')
  await host.getByLabel('Nickname').fill('Dhruv')
  await click(host, 'Create room')
  await host.locator('.tile').filter({ hasText: 'Most Likely To' }).click()
  await click(host, 'Pick for the room')
  await expect(button(host, 'Start game')).toBeDisabled()
  const a = await friend(browser, host, 'Mira', 'Mint frown')
  const b = await friend(browser, host, 'Tara', 'Sunny laugh')
  await click(host, '3')
  await click(host, 'Start game')
  await expect(host.locator('.question')).toBeVisible()
  return { a, b, frames }
}

async function act(p: Page, action: string, roundId: string, value?: unknown) {
  return p.evaluate(
    async (args) =>
      (
        await fetch('/api/rooms/' + location.pathname.split('/').pop() + '/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(args),
        })
      ).status,
    { action, roundId, value },
  )
}
async function vote(p: Page, name: string) {
  await click(p, name)
  await click(p, 'Lock vote')
}
test('private voting, early reveal, ties, all passes, recap and replay', async ({
  browser,
  page: host,
}, info) => {
  test.setTimeout(55000)
  const { a, b, frames } = await start(browser, host)
  const first = frames.at(-1)!
  const id = first.round!.id
  const prompt = await host.locator('.question h1').innerText()
  await expect(a.locator('.question h1')).toHaveText(prompt)
  await expect(button(host, 'Dhruv')).toHaveCount(0)
  await expect(button(a, 'End game')).toHaveCount(0)
  expect(await act(a, 'end', id)).toBe(403)
  expect(await act(host, 'vote', id, first.me)).toBe(409)
  await host.screenshot({ path: info.outputPath('vote.png'), fullPage: true })
  await a.screenshot({ path: info.outputPath('phone.png'), fullPage: true })
  await vote(host, 'Mira')
  await expect(a.getByText('1 of 3 responded')).toBeVisible()
  expect(await act(host, 'vote', id, null)).toBe(409)
  await host.reload()
  await expect(host.getByText('Response locked!')).toBeVisible()
  await vote(b, 'Mira')
  await expect(host.getByText('2 of 3 responded')).toBeVisible()
  for (const frame of frames.filter((f) => f.round)) {
    expect(Object.keys(frame.round!).sort()).toEqual(
      [
        'id',
        'number',
        'rounds',
        'phase',
        'prompt',
        'nominees',
        'submitted',
        'responses',
        'now',
        'deadline',
      ].sort(),
    )
    expect(frame.round?.nominees.every((n) => Object.keys(n).length === 3)).toBe(true)
  }
  await vote(a, 'Tara')
  for (const p of [a, b, host]) {
    await expect(p.getByText('Mira takes it!')).toBeVisible()
    await expect(p.locator('.scoreRow').first()).toHaveText('Mira2 votes')
  }
  await host.screenshot({ path: info.outputPath('reveal.png'), fullPage: true })
  await click(host, 'Next round')
  await expect(host.locator('.question h1')).not.toHaveText(prompt)
  expect(await act(host, 'vote', id, null)).toBe(409)
  await Promise.all([vote(host, 'Tara'), vote(a, 'Dhruv'), vote(b, 'Mira')])
  await expect(host.getByText('It’s a tie!')).toBeVisible()
  await click(host, 'Next round')
  await Promise.all([host, a, b].map((p) => click(p, 'Pass')))
  await expect(a.getByText('No votes this time')).toBeVisible()
  await click(host, 'See recap')
  await expect(a.locator('.summary>div')).toHaveCount(3)
  await click(host, 'Play again')
  await expect(b.getByText('Round 1 / 3')).toBeVisible()
  await click(host, 'End game')
  await click(host, 'Return to lobby')
  await expect(a.locator('.gameCard')).toHaveCount(6)
  await Promise.all([a.close(), b.close()])
})

test('server deadline reveals without input, late join sits out until the next round', async ({
  browser,
  page: host,
}) => {
  test.setTimeout(65000)
  const { a, b, frames } = await start(browser, host)
  const first = frames.at(-1)!.round!
  const t = Date.now()
  await vote(a, 'Tara')
  const guest = await browser.newPage()
  const guestFrames = observe(guest)
  await guest.goto(host.url())
  await guest.getByLabel('Nickname').fill('Neel')
  await click(guest, 'Join room')
  await expect(guest.getByText('Game in progress')).toBeVisible()
  expect(await act(guest, 'vote', first.id, null)).toBe(409)
  await expect(host.getByRole('timer')).not.toHaveText('30s')
  await expect(host.getByText('Tara takes it!')).toBeVisible({ timeout: 38000 })
  expect(Date.now() - t).toBeGreaterThan(27500)
  expect(await act(b, 'vote', first.id, null)).toBe(409)
  await expect(a.locator('.scoreRow').first()).toHaveText('Tara1 vote')
  expect(guestFrames.at(-1)?.round?.counts).toBeUndefined()
  await click(host, 'Next round')
  await expect(guest.getByText('0 of 4 responded')).toBeVisible()
  await Promise.all([a.close(), b.close(), guest.close()])
})

test('disconnect pauses a three-person game and restores a locked vote', async ({
  browser,
  page: host,
}) => {
  const { a, b } = await start(browser, host)
  await vote(b, 'Dhruv')
  await expect(a.getByText('1 of 3 responded')).toBeVisible()
  await b.goto('about:blank')
  await expect(host.getByText('Waiting for a friend')).toBeVisible({ timeout: 10000 })
  await b.goto(host.url())
  await expect(b.getByText('Response locked!')).toBeVisible()
  await expect(host.getByRole('timer')).toBeVisible()
  await click(a, 'Leave')
  await click(a, 'Leave room')
  await expect(host.getByText(/The game ended because/)).toBeVisible()
  await expect(button(host, 'Start game')).toBeDisabled()
  await Promise.all([a.close(), b.close()])
})
