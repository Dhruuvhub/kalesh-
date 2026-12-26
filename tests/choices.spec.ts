import { test, expect, type Page, type Browser } from '@playwright/test'
import type { Lobby } from '../src/shared'
import custom from '../question-packs/custom.json' with { type: 'json' }
import { renderNames } from '../src/prompt-template'

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
const never = 'Never Have I Ever'
const rather = 'Would You Rather'

function monitor(p: Page) {
  const frames: Lobby[] = []
  p.on('websocket', (socket) =>
    socket.on('framereceived', ({ payload }) => {
      if (typeof payload === 'string' && payload.startsWith('{')) frames.push(JSON.parse(payload))
    }),
  )
  return frames
}
async function action(p: Page, action: string, value: string, roundId?: string) {
  return p.evaluate(
    async (data) =>
      (
        await fetch('/api/rooms/' + location.pathname.split('/').pop() + '/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        })
      ).status,
    { action, value, roundId },
  )
}
async function join(browser: Browser, host: Page, name: string, avatar: string) {
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const frames = monitor(guest)
  await guest.goto(host.url())
  await guest.getByLabel('Nickname').fill(name)
  await click(guest, avatar)
  await click(guest, 'Join room')
  await expect(host.locator('.person').filter({ hasText: name })).toContainText('In lobby')
  return { guest, frames }
}
async function setup(browser: Browser, host: Page, game: string) {
  const frames = monitor(host)
  await host.goto('/create')
  await host.getByLabel('Nickname').fill('Dhruv')
  await click(host, 'Create room')
  await host.locator('.tile').filter({ hasText: game }).click()
  await click(host, 'Pick for the room')
  await expect(host.getByRole('button', { name: 'Start game' })).toBeDisabled()
  const friend = await join(browser, host, 'Mira', 'Mint frown')
  await click(host, '3')
  return { hostFrames: frames, ...friend }
}
async function answer(p: Page, i: number) {
  await p.locator('.sides button').nth(i).click()
  await click(p, 'Lock answer')
}
async function fits(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

test('Custom shows the same matched choices on two devices and on reconnect', async ({
  browser,
  page: host,
}) => {
  const { guest, frames, hostFrames } = await setup(browser, host, rather)
  try {
    await click(host, 'Advanced')
    await click(host, 'Spicy')
    await click(host, 'Easy')
    await click(host, 'Custom')
    for (const p of [host, guest]) {
      await p.getByLabel('Gender').selectOption(p === host ? 'man' : 'woman')
      await p.getByLabel('Relationship').selectOption('single')
      await click(p, 'Save details')
    }
    await click(host, 'Start game')
    await expect(guest.locator('.sides button')).toHaveCount(2)
    const choices = hostFrames.at(-1)!.round!.options!
    const possible = custom.Singles.Easy.rather.flatMap((options) => [
      options.map((s) => renderNames(s, 'Dhruv', 'Mira')),
      options.map((s) => renderNames(s, 'Mira', 'Dhruv')),
    ])
    if (possible.length) expect(possible).toContainEqual(choices)
    expect(frames.at(-1)!.round!.options).toEqual(choices)
    await guest.reload()
    for (const p of [guest, host]) {
      await expect(p.locator('.sides button')).toContainText(choices)
      await fits(p)
    }
  } finally {
    await guest.close()
  }
})

test('Anonymous keeps answers unlinked through refresh, recap and replay', async ({
  browser,
  page: host,
}, info) => {
  const { guest, frames, hostFrames } = await setup(browser, host, never)
  await expect(guest.locator('.modePicker')).toContainText('Anonymous')
  expect(await action(guest, 'mode', 'classic')).toBe(403)
  await click(host, 'Start game')
  await expect(guest.locator('.question .tag')).toHaveText('Anonymous')
  const id = frames.at(-1)!.round!.id
  expect(await action(host, 'mode', 'classic')).toBe(409)
  expect(await action(host, 'vote', 'invalid', id)).toBe(409)
  const choice = guest.locator('.sides button').first()
  await choice.click()
  await click(guest, 'Rules')
  await expect(guest.getByRole('dialog', { name: never })).toContainText('I have')
  await click(guest, 'Back to game')
  await expect(choice).toHaveAttribute('aria-pressed', 'true')
  await click(guest, 'Lock answer')
  await expect(guest.getByText('Response locked!')).toBeVisible()
  await guest.reload()
  await expect(guest.getByText('Response locked!')).toBeVisible()
  expect(await action(guest, 'vote', 'b', id)).toBe(409)
  await answer(host, 1)
  for (const p of [guest, host]) {
    await expect(p.locator('.share strong')).toHaveText(['50%', '50%'])
    await expect(p.locator('.team')).toHaveCount(0)
    await expect(p.locator('.choiceReveal')).not.toContainText(/Dhruv|Mira/)
    await fits(p)
  }
  await host.screenshot({ path: info.outputPath('anonymous.png') })
  await click(host, 'Next round')
  await Promise.all([click(guest, 'Pass'), click(host, 'Pass')])
  await expect(host.getByText('No answers this round')).toBeVisible()
  await click(host, 'Next round')
  await Promise.all([answer(host, 1), click(guest, 'Pass')])
  await expect(host.locator('.share strong')).toHaveText(['0%', '100%'])
  await click(host, 'See recap')
  await expect(guest.locator('.summary>div')).toHaveCount(3)
  await expect(host.locator('.summary')).not.toContainText(/Dhruv|Mira/)
  for (const f of [...frames, ...hostFrames]) {
    if (!f.round) continue
    expect(f.mode).toBe('anonymous')
    expect(f.round.groups).toBeUndefined()
    expect(f.round).not.toHaveProperty('responded')
    if (f.round.phase !== 'reveal') expect(f.round.counts).toBeUndefined()
    for (const h of f.round.highlights ?? []) {
      expect(h.winners).toEqual([])
      expect(JSON.stringify(h)).not.toMatch(/Mira|Dhruv/)
    }
  }
  await click(host, 'Play again')
  await expect(guest.locator('.question .tag')).toHaveText('Anonymous')
  await guest.close()
})

test('Named discloses the mode first and groups named answers only after the reveal', async ({
  browser,
  page: host,
}, info) => {
  const { guest, frames, hostFrames } = await setup(browser, host, never)
  await host.getByRole('switch', { name: 'Show names at reveal' }).click()
  await expect(guest.locator('.modePicker')).toContainText('Named')
  await click(host, 'Start game')
  await expect(guest.locator('.question .tag')).toHaveText('Named')
  await expect(host.locator('.options button')).toHaveCount(0)
  await expect(host.locator('.sides button')).toHaveText([/I have$/, /I haven’t$/])
  await host.screenshot({ path: info.outputPath('classic.png') })
  await answer(host, 0)
  await expect(guest.getByText('1 of 2 responded')).toBeVisible()
  for (const f of [...frames, ...hostFrames]) {
    expect(f.round?.groups).toBeUndefined()
    expect(f.round?.counts).toBeUndefined()
  }
  await answer(guest, 1)
  await expect(guest.locator('.team')).toHaveText(['Dhruv', 'Mira'])
  await expect(host.locator('.team img')).toHaveCount(2)
  await guest.screenshot({ path: info.outputPath('phone.png'), fullPage: true })
  await click(host, 'Next round')
  await Promise.all([answer(host, 1), click(guest, 'Pass')])
  await expect(host.locator('.team')).toHaveText(['', 'Dhruv'])
  await click(host, 'End game')
  await click(host, 'Return to lobby')
  await host.locator('.tile').filter({ hasText: never }).click()
  await click(host, 'Pick for the room')
  await expect(guest.locator('.modePicker')).toContainText('Anonymous')
  await guest.close()
})

test('Would You Rather reveals animated splits, excludes passes and recaps answers', async ({
  browser,
  page: host,
}, info) => {
  const { guest, frames } = await setup(browser, host, rather)
  const { guest: third } = await join(browser, host, 'Tara', 'Sunny laugh')
  await click(host, 'Start game')
  await expect(guest.locator('.sides button')).toHaveCount(2)
  await fits(guest)
  const choices = frames.at(-1)!.round!.options!
  await host.screenshot({ path: info.outputPath('rather.png') })
  await Promise.all([answer(host, 0), answer(guest, 1)])
  await expect(third.getByText('2 of 3 responded')).toBeVisible()
  expect(frames.at(-1)!.round!.groups).toBeUndefined()
  await answer(third, 0)
  for (const p of [host, guest, third]) {
    await expect(p.locator('.share strong')).toHaveText(['67%', '33%'])
    await expect(p.locator('.team')).toHaveText(['DhruvTara', 'Mira'])
    await expect(p.locator('.team img')).toHaveCount(3)
    await expect(p.locator('.sideResult h2')).toHaveText(choices)
    await fits(p)
  }
  await host.screenshot({ path: info.outputPath('split.png'), fullPage: true })
  await guest.screenshot({ path: info.outputPath('phone.png'), fullPage: true })
  await click(host, 'Next round')
  await Promise.all([answer(host, 1), answer(guest, 0), click(third, 'Pass')])
  await expect(guest.locator('.share strong')).toHaveText(['50%', '50%'])
  await expect(guest.locator('.team')).not.toContainText(['Tara', 'Tara'])
  await click(host, 'Next round')
  await Promise.all([host, guest, third].map((p) => click(p, 'Pass')))
  await expect(host.getByText('No answers this round')).toBeVisible()
  await click(host, 'See recap')
  await expect(guest.locator('.summary>div')).toHaveCount(3)
  const prompts = frames.filter((f) => f.round?.phase === 'voting').map((f) => f.round!.prompt)
  expect(new Set(prompts).size).toBe(3)
  await expect(guest.locator('.summary b').first()).toContainText(choices[0])
  await click(host, 'Back to lobby')
  await expect(third.locator('.gameCard')).toHaveCount(8)
  await Promise.all([guest.close(), third.close()])
})
