import { test, expect, type Page, type Browser } from '@playwright/test'
import { beginCards, cardCommand, settleCards, cardView } from '../worker/cards'
import { confessions, hotSeat, type Lobby } from '../src/shared'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const click = (page: Page, name: string) => button(page, name).click()
function observe(p: Page) {
  const frames: Lobby[] = []
  p.on('websocket', (ws) =>
    ws.on('framereceived', ({ payload }) => {
      if (typeof payload === 'string' && payload.startsWith('{')) frames.push(JSON.parse(payload))
    }),
  )
  return { page: p, frames, latest: () => frames.at(-1)! }
}
async function action(p: Page, roundId: string, action: string, value?: unknown) {
  return p.evaluate(
    async (data) =>
      (
        await fetch('/api/rooms/' + location.pathname.split('/').pop() + '/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        })
      ).status,
    { roundId, action, value },
  )
}
async function join(browser: Browser, url: string, name: string) {
  const guest = observe(await browser.newPage({ viewport: { width: 390, height: 844 } }))
  await guest.page.goto(url)
  await guest.page.getByLabel('Nickname').fill(name)
  await click(guest.page, name === 'Mira' ? 'Mint frown' : 'Sunny laugh')
  await click(guest.page, 'Join room')
  await expect(guest.page.locator('.count')).toBeVisible()
  return guest
}
async function setup(host: Page, browser: Browser, game: string) {
  const lead = observe(host)
  await host.goto('/create')
  await host.getByLabel('Nickname').fill('Dhruv')
  await click(host, 'Create room')
  await host.locator('.tile').filter({ hasText: game }).click()
  await click(host, 'Pick for the room')
  await expect(host.getByRole('switch')).toHaveCount(0)
  await click(host, '3')
  const a = await join(browser, host.url(), 'Mira')
  await expect(button(host, 'Start game')).toBeDisabled()
  const b = await join(browser, host.url(), 'Neel')
  await click(host, 'Start game')
  const players = [lead, a, b]
  for (const { page } of players) await expect(page.locator('.cardBanner')).toBeVisible()
  return players
}

test('card timers, shuffle thresholds and deletion without waiting five minutes', () => {
  const seats = ['one', 'two', 'three', 'four'].map((id, avatar) => ({
    id,
    avatar,
    name: id,
    connection: id,
  }))
  let texts: string[] = []
  const queue = {
    read: () => [...texts],
    write: (q: string[]) => {
      texts = q
    },
    clear: () => {
      texts = []
    },
  }
  const round = beginCards(confessions, seats, 3, 1000)
  for (const seat of seats.slice(0, 3))
    expect(
      cardCommand(round, queue, seat.id, false, 'submitCard', 'Message ' + seat.avatar, 2000),
    ).toBeUndefined()
  expect(JSON.stringify(round)).not.toContain('Message')
  settleCards(round, queue, seats, 60999)
  expect(round.phase).toBe('collect')
  settleCards(round, queue, seats, 61000)
  expect(round.phase).toBe('reveal')
  expect(cardView(round, queue, 'other').text).toBeUndefined()
  expect(texts).toHaveLength(3)
  expect(cardCommand(round, queue, 'one', true, 'discardCard', null, 62000)).toBeUndefined()
  expect(texts).toHaveLength(2)
  settleCards(round, queue, seats, 362000)
  expect(round.ending).toBe('expired')
  expect(texts).toHaveLength(0)
  const next = beginCards(hotSeat, seats, 3, 1000)
  const author = seats.find((p) => p.id !== next.chair?.id)!
  cardCommand(next, queue, author.id, false, 'submitCard', 'Solo question', 2000)
  settleCards(next, queue, seats, 61000)
  expect(next.ending).toBe('insufficient')
  expect(texts).toHaveLength(0)
})

test('confessions hide activity and authors, filter late joiners and clear on pass', async ({
  browser,
  page: host,
}, info) => {
  const people = await setup(host, browser, 'Anonymous Confessions')
  const [lead, a, b] = people
  const id = lead.latest().cards!.id
  const hint = await host.getByRole('textbox').getAttribute('placeholder')
  await click(host, 'Another idea')
  await expect(host.getByRole('textbox')).not.toHaveAttribute('placeholder', hint!)
  await host.screenshot({ path: info.outputPath('write.png'), fullPage: true })
  const entries = [
    'I invented my own nickname.',
    'I set five alarms every night.',
    '<b>Plain text only</b>',
  ]
  expect(await action(host, id, 'submitCard', 'x'.repeat(141))).toBe(409)
  expect(await action(host, id, 'submitCard', ' ')).toBe(409)
  const before = lead.frames.length
  await a.page.getByRole('textbox').fill(entries[1])
  await click(a.page, 'Send confession')
  await expect(a.page.getByText('You’re all set!')).toBeVisible()
  expect(lead.frames).toHaveLength(before)
  expect(await action(a.page, id, 'submitCard', 'Double')).toBe(409)
  await a.page.reload()
  await expect(a.page.getByText('You’re all set!')).toBeVisible()
  const late = await join(browser, host.url(), 'Zoya')
  await expect(late.page.getByText('Game in progress')).toBeVisible()
  expect(await action(late.page, id, 'submitCard', 'Not eligible')).toBe(409)
  for (const i of [0, 2]) {
    const p = people[i].page
    await p.getByRole('textbox').fill(entries[i])
    await click(p, 'Send confession')
  }
  const seen = new Set()
  for (let i = 0; i < 3; i++) {
    const card = host.locator('blockquote')
    await expect(card).toBeVisible()
    const text = await card.innerText()
    expect(entries).toContain(text)
    expect(seen.has(text)).toBe(false)
    seen.add(text)
    await expect(card.locator('b')).toHaveCount(0)
    await expect(b.page.locator('blockquote')).toHaveText(text)
    const current = lead.latest().cards!.id
    if (i === 0) {
      await b.page.screenshot({ path: info.outputPath('card.png'), fullPage: true })
      await click(b.page, 'Hide for me')
      await expect(b.page.locator('blockquote')).toHaveText('Card hidden')
      await expect(card).toHaveText(text)
      expect(await action(a.page, current, 'discardCard')).toBe(409)
    }
    await click(host, 'Next confession')
    expect(await action(host, current, 'discardCard')).toBe(409)
    if (i === 2) await expect(card).toHaveCount(0)
    else await expect(card).not.toHaveText(text)
  }
  expect(seen.size).toBe(3)
  for (const person of people)
    for (const frame of person.frames) {
      const r = frame.cards
      if (!r) continue
      expect(r).not.toHaveProperty('responded')
      expect(r).not.toHaveProperty('author')
      if (r.phase !== 'reveal') expect(r.text).toBeUndefined()
      expect(entries.filter((text) => JSON.stringify(frame).includes(text)).length).toBeLessThanOrEqual(
        1,
      )
    }
  for (const f of late.frames) expect(f.cards?.text).toBeUndefined()
  await click(host, 'Next round')
  await expect(late.page.getByRole('textbox')).toBeVisible()
  for (const person of [...people, late]) await click(person.page, 'Pass')
  await expect(host.getByText(/Fewer than three/)).toBeVisible()
  await click(host, 'End game')
  await click(host, 'Return to lobby')
  await expect(a.page.locator('.gameCard')).toHaveCount(8)
  await Promise.all([a.page.close(), b.page.close(), late.page.close()])
})

test('Hot Seat rotates, privately discards and shares only after approval', async ({
  page: host,
  browser,
}, info) => {
  const people = await setup(host, browser, 'The Hot Seat')
  const lead = people[0]
  const chairs = new Set<string>()
  for (let i = 0; i < 3; i++) {
    await expect(host.locator('[role="timer"]')).toBeVisible()
    const round = lead.latest().cards!
    const chair = people.find((p) => p.latest().me === round.chair!.id)!
    const others = people.filter((p) => p !== chair)
    chairs.add(round.chair!.id)
    await expect(chair.page.getByRole('textbox')).toHaveCount(0)
    expect(await action(chair.page, round.id, 'submitCard', 'Own question')).toBe(409)
    if (i === 2) {
      await click(others[0].page, 'Pass')
      await others[1].page.getByRole('textbox').fill('Question below threshold')
      await click(others[1].page, 'Send question')
      await expect(host.getByText(/Fewer than two/)).toBeVisible()
      break
    }
    const qs = ['What made you smile today?', 'Which song could you sing by heart?'].map(
      (q) => q + ' ' + (i + 1),
    )
    for (const [n, p] of others.entries()) {
      await p.page.getByRole('textbox').fill(qs[n])
      await click(p.page, 'Send question')
    }
    await expect(chair.page.locator('blockquote')).toBeVisible()
    const secret = await chair.page.locator('blockquote').innerText()
    const previewId = chair.latest().cards!.id
    expect(qs).toContain(secret)
    await expect(others[0].page.getByText('Private preview')).toBeVisible()
    expect(await action(others[0].page, previewId, 'shareCard')).toBe(409)
    await host.reload()
    await expect(host.locator('.cardBanner')).toBeVisible()
    await expect(chair.page.locator('blockquote')).toHaveText(secret)
    if (i === 0) await chair.page.screenshot({ path: info.outputPath('private.png'), fullPage: true })
    await click(chair.page, 'Skip privately')
    await expect(chair.page.locator('blockquote')).not.toHaveText(secret)
    expect(await action(chair.page, previewId, 'shareCard')).toBe(409)
    const shared = qs.find((q) => q !== secret)!
    await click(chair.page, 'Share with group')
    for (const p of others) {
      await expect(p.page.locator('blockquote')).toHaveText(shared)
      expect(JSON.stringify(p.frames)).not.toContain(secret)
      for (const frame of p.frames.filter(
        (f) => f.cards?.phase === 'review' && f.cards.chair?.id !== f.me,
      ))
        expect(frame.cards?.text).toBeUndefined()
    }
    if (i === 0) await host.screenshot({ path: info.outputPath('shared.png'), fullPage: true })
    await click(chair.page, 'Done answering')
    await click(host, 'Next player')
  }
  expect(chairs.size).toBe(3)
  await click(host, 'Play again')
  await expect(host.locator('[role="timer"]')).toBeVisible()
  await click(host, 'End turn')
  await click(host, 'Discard all')
  await expect(host.getByText('The remaining cards were discarded.')).toBeVisible()
  await Promise.all(people.slice(1).map((p) => p.page.close()))
})
