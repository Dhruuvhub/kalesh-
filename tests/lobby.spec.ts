import { test, expect, type Page } from '@playwright/test'

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
async function create(page: Page) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Create a room' }).click()
  await page.getByLabel('Nickname').fill('Dhruv')
  await click(page, 'Create room')
  await expect(page.getByText('Dhruv (you)')).toBeVisible()
  return page.locator('header .code').innerText()
}
async function join(page: Page, name: string) {
  await page.getByLabel('Nickname').fill(name)
  await click(page, 'Join room')
}
test('desktop and phone share a live room', async ({ page: host, browser }, testInfo) => {
  await host.goto('/')
  await expect(host.getByRole('link', { name: 'Create a room' })).toBeVisible()
  await host.screenshot({ path: testInfo.outputPath('home.png') })
  const code = await create(host)
  await click(host, 'Invite')
  const invite = await host.getByLabel('Room link').inputValue()
  expect(invite).toBe(host.url())
  await click(host, 'Close')
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await guest.goto(invite)
  await expect(guest.getByLabel('Room code')).toHaveValue(code)
  await join(guest, 'dhruv')
  await expect(guest.getByRole('alert')).toContainText('taken')
  await click(host, 'Lock room')
  await expect(host.getByText('Unlock')).toBeVisible()
  await join(guest, 'Mira')
  await expect(guest.getByRole('alert')).toContainText('locked')
  await click(host, 'Unlock')
  await expect(host.getByText('Lock room')).toBeVisible()
  await click(guest, 'Mint frown')
  await join(guest, 'Mira')
  await expect(host.getByText('Mira', { exact: true })).toBeVisible()
  await click(guest, 'Toggle players')
  await expect(guest.getByText('Dhruv', { exact: true })).toBeVisible()
  await host.locator('.tile').filter({ hasText: 'Most Likely To' }).click()
  await click(host, 'Pick for the room')
  await expect(guest.locator('.chosen')).toContainText('Most Likely To')
  await click(guest, 'I’m ready')
  await expect(host.locator('.chosen')).toContainText('1 of 2 ready')
  await host.screenshot({ path: testInfo.outputPath('lobby.png'), fullPage: true })
  await guest.screenshot({ path: testInfo.outputPath('phone.png'), fullPage: true })
  await guest.reload()
  await expect(guest.locator('.chosen')).toContainText('1 of 2 ready')
  await expect(host.locator('.person')).toHaveCount(2)
  const forbidden = await guest.evaluate(
    async (code) =>
      (
        await fetch('/api/rooms/' + code + '/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'lock' }),
        })
      ).status,
    code,
  )
  expect(forbidden).toBe(403)
  await click(host, 'Manage Mira')
  await click(host, 'Make host')
  await expect(guest.getByText('Lock room')).toBeVisible()
  await click(guest, 'Leave')
  await click(guest, 'Leave room')
  await expect(host.locator('.person')).toHaveCount(1)
  await expect(host.getByText('Lock room')).toBeVisible()
  await guest.close()
})

test('join by code, take over a tab and remove a player', async ({ page: host, browser }) => {
  const code = await create(host)
  const context = await browser.newContext()
  const guest = await context.newPage()
  await guest.goto('/join')
  await guest.getByLabel('Room code').fill(code.toLowerCase())
  await join(guest, 'Neel')
  await expect(guest.getByText('Neel (you)')).toBeVisible()
  const other = await guest.context().newPage()
  await other.goto(guest.url())
  await expect(guest.getByText('Room open in another tab')).toBeVisible()
  await expect(other.getByText('Neel (you)')).toBeVisible()
  await click(host, 'Manage Neel')
  await click(host, 'Remove')
  await expect(other.getByRole('alert')).toContainText('removed')
  await expect(host.locator('.person')).toHaveCount(1)
  await guest.context().close()
})

test('reserves the host seat and transfers control after a disconnect', async ({
  page: host,
  browser,
}) => {
  test.setTimeout(65000)
  await create(host)
  const guest = await browser.newPage()
  await guest.goto(host.url())
  await join(guest, 'Tara')
  await expect(guest.getByText('Tara (you)')).toBeVisible()
  await host.close()
  await expect(guest.getByText('Reconnecting', { exact: true })).toBeVisible({ timeout: 12000 })
  await expect(guest.getByText('Lock room')).toBeVisible({ timeout: 42000 })
  await guest.close()
})

test('a burst of concurrent joins cannot overfill the lobby', async ({ page: host, playwright }) => {
  const code = await create(host)
  const origin = new URL(host.url()).origin
  const clients = await Promise.all(Array.from({ length: 12 }, () => playwright.request.newContext()))
  try {
    const responses = await Promise.all(
      clients.map((c, i) =>
        c.post(origin + '/api/rooms/' + code + '/join', {
          headers: { Origin: origin },
          data: { name: 'Friend ' + i, avatar: i % 7 },
        }),
      ),
    )
    expect(responses.filter((r) => r.status() === 201)).toHaveLength(11)
    expect(responses.filter((r) => r.status() === 409)).toHaveLength(1)
    await expect(host.locator('.person')).toHaveCount(12)
  } finally {
    await Promise.all(clients.map((c) => c.dispose()))
  }
})

test('phone hosts can preview games, adjust a pick and go back to the game list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/create')
  await page.getByLabel('Nickname').fill('Dhruv')
  await click(page, 'Create room')
  await click(page, 'Toggle players')
  await expect(page.getByText('Dhruv (you)')).toBeVisible()
  await click(page, 'Toggle players')
  await expect(page.locator('.gameCard')).toHaveCount(8)
  await expect(page.getByText('Parallel Minds')).toHaveCount(0)
  for (const card of await page.locator('.gameCard').all()) {
    const name = await card.locator('.title').innerText()
    await card.click()
    const rules = page.getByRole('dialog', { name })
    await expect(rules.getByText('How to play')).toBeVisible()
    await expect(rules.getByRole('listitem')).toHaveCount(3)
    await expect(rules.getByRole('button', { name: 'Pick for the room' })).toBeInViewport()
    await click(page, 'Close')
  }
  await click(page, 'Surprise me')
  await expect(page.getByRole('button', { name: 'Pick for the room' })).toBeVisible()
  await click(page, 'Close')
  await page.getByRole('button', { name: /Most Likely To/ }).click()
  await click(page, 'Pick for the room')
  await expect(page.locator('.setup')).toBeVisible()
  await expect(page.locator('.tiles')).not.toBeVisible()
  await expect(page.getByRole('button', { name: 'Start game' })).toBeInViewport({ ratio: 1 })
  await click(page, 'Hard')
  await click(page, 'Rules')
  await click(page, 'Back to lobby')
  await expect(page.getByRole('button', { name: 'Hard' })).toHaveAttribute('aria-pressed', 'true')
  await click(page, 'Change game')
  await expect(page.locator('.gameCard')).toHaveCount(8)
  await expect(page.locator('.setup')).not.toBeVisible()
})
