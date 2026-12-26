import { test, expect, type Page } from '@playwright/test'
import { beginGrid, placeLetter, reconcileGrid, isWord } from '../worker/grid'
import type { GridState, Lobby } from '../src/shared'

const seats = Array.from({ length: 12 }, (_, i) => ({ id: String(i), name: 'Friend ' + i }))
function place(g: GridState, index: number, letter: string) {
  expect(placeLetter(g, g.players[g.current].id, { move: g.moves, index, letter })).toBeUndefined()
}

test('Level 80 words, crossing, extending, bridging and board-wide repeats', () => {
  for (const word of [
    'AT',
    'CAT',
    'CAR',
    'CATS',
    'COLOR',
    'COLOUR',
    'QI',
    'AX',
    'ZEPHYR',
    'PLAYING',
  ])
    expect(isWord(word), word).toBe(true)
  for (const word of ['A', 'XQZT', 'ABCD', 'CEO', 'USA', 'ETC', 'KG'])
    expect(isWord(word), word).toBe(false)
  const g = beginGrid(seats.slice(0, 3), 16)
  place(g, 1, 'A')
  place(g, 2, 'T')
  expect(g.players[1].score).toBe(2)
  place(g, 16, 'A')
  place(g, 32, 'R')
  place(g, 0, 'c')
  expect(g.last?.scored).toEqual(['CAT', 'CAR'])
  expect(g.players[1].score).toBe(8)
  place(g, 3, 'S')
  expect(g.last?.scored).toEqual(['CATS'])
  expect(g.players[2].score).toBe(4)
  place(g, 80, 'C')
  place(g, 82, 'T')
  place(g, 81, 'A')
  expect(g.last).toEqual({ index: 81, scored: [], repeats: ['CAT'] })
  expect(g.players[2].score).toBe(4)
  const bridge = beginGrid(seats, 8)
  place(bridge, 0, 'C')
  place(bridge, 1, 'A')
  place(bridge, 3, 'S')
  place(bridge, 2, 'T')
  expect(bridge.last?.scored).toEqual(['CATS'])
  expect(bridge.words.map((w) => w.word)).not.toContain('AT')
  expect(bridge.words.map((w) => w.word)).not.toContain('CAT')
})

test('J6 completes PEDAL inside TAPEDAL and cannot score it or DAL again elsewhere', () => {
  for (const size of [12, 16]) {
    const g = beginGrid(seats.slice(0, 2), size)
    for (const row of [5, 9]) {
      const start = row * size + 3
      for (const [i, letter] of [...'TAPEDA'].entries()) place(g, start + i, letter)
      const player = g.players[g.current]
      const before = player.score
      place(g, start + 6, 'L')
      expect(player.score - before).toBe(row === 5 ? 5 : 0)
      expect(g.last?.scored).toEqual(row === 5 ? ['PEDAL'] : [])
      expect(g.last?.repeats).toEqual(row === 5 ? [] : ['PEDAL'])
    }
    expect(g.words.filter((w) => w.word === 'PEDAL')).toHaveLength(1)
    expect(g.words.some((w) => w.word === 'DAL')).toBe(false)
  }
})

test('embedded words can cross through a new middle tile, with extra letters on both ends', () => {
  const g = beginGrid(seats, 8)
  // XCATQ across and XCARZ down, sharing the new A.
  for (const [i, letter] of [...'XC TQ'].entries()) if (letter !== ' ') place(g, 16 + i, letter)
  for (const [i, letter] of [...'XC RZ'].entries()) if (letter !== ' ') place(g, 2 + i * 8, letter)
  const player = g.players[g.current]
  place(g, 18, 'A')
  expect(g.last?.scored).toEqual(['CAT', 'CAR'])
  expect(player.score).toBe(6)
})

test('a leading tile can complete a word, but unrelated tiles and gaps cannot score it', () => {
  const g = beginGrid(seats, 8)
  for (const [i, letter] of [...'PPLEQ'].entries()) place(g, i + 2, letter)
  place(g, 0, 'X')
  place(g, 1, 'A')
  expect(g.last?.scored).toEqual(['APPLE'])
  place(g, 16, 'C')
  place(g, 17, 'A')
  place(g, 20, 'T')
  expect(g.last?.scored).toEqual([])
  place(g, 18, 'T')
  expect(g.last?.scored).toContain('CAT')
  place(g, 19, 'Q')
  expect(g.last).toEqual({ index: 19, scored: [], repeats: [] })
})

test('equal-length matches score only one word and prefer a new spelling', () => {
  const g = beginGrid(seats, 8)
  for (const start of [0, 16]) {
    for (const [i, letter] of [...'CA AX'].entries())
      if (letter !== ' ') place(g, start + i, letter)
    place(g, start + 2, 'T')
    expect(g.last?.scored).toEqual([start === 0 ? 'CAT' : 'TAX'])
  }
})

test('same word in both directions counts once, no row wrapping, reverse or diagonal scoring', () => {
  const g = beginGrid(seats, 8)
  place(g, 7, 'A')
  place(g, 8, 'T')
  place(g, 18, 'A')
  place(g, 27, 'T')
  place(g, 40, 'O')
  place(g, 41, 'G')
  expect(g.words).toEqual([])
  place(g, 54, 'A')
  place(g, 55, 'T')
  place(g, 61, 'A')
  place(g, 62, 'T')
  expect(g.words.filter((w) => w.word === 'AT')).toHaveLength(1)
  const both = beginGrid(seats, 8)
  place(both, 1, 'T')
  place(both, 8, 'T')
  place(both, 0, 'A')
  expect(both.players[2].score).toBe(2)
})

test('fixed turn rotation for 2–12, invalid requests, reconnect grace, departure, and full board', () => {
  for (let n = 2; n <= 12; n++) {
    const g = beginGrid(seats.slice(0, n), 8)
    expect(new Set(g.players.map((p) => p.color)).size).toBe(n)
    expect(g.players.every((p, i) => Number(p.id) === (Number(g.players[0].id) + i) % n)).toBe(true)
    const id = g.players[0].id
    for (const letter of ['', '12', 'AB', 'é', '5', null])
      expect(placeLetter(g, id, { index: 0, letter, move: 0 })).toBeTruthy()
    for (const index of [0.2, -1, 64, '0'])
      expect(placeLetter(g, id, { index, letter: 'A', move: 0 })).toBeTruthy()
    expect(placeLetter(g, id, { index: 0, letter: 'a', move: 1 })).toBeTruthy()
    expect(placeLetter(g, g.players[1].id, { index: 0, letter: 'a', move: 0 })).toBeTruthy()
    expect(g.moves).toBe(0)
    for (let i = 0; i < 64; i++) {
      expect(g.current).toBe(i % n)
      place(g, i, 'x')
      if (i === 0)
        expect(placeLetter(g, g.players[1].id, { index: 0, letter: 'a', move: 1 })).toBeTruthy()
    }
    expect(g.current).toBe(-1)
    expect(g.cells.every((c) => c?.letter === 'X')).toBe(true)
    expect(placeLetter(g, id, { index: 0, letter: 'A', move: 64 })).toBeTruthy()
  }
  const g = beginGrid(seats.slice(0, 3), 8)
  place(g, 0, 'A')
  expect(reconcileGrid(g, g.players)).toBe(true)
  expect(g.current).toBe(1)
  expect(reconcileGrid(g, [g.players[0], g.players[2]])).toBe(true)
  expect(g.current).toBe(2)
  expect(reconcileGrid(g, [g.players[2]])).toBe(false)
})

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
test('two live devices share the board, enforce turns and recover after refresh', async ({
  page: host,
  browser,
}, info) => {
  test.setTimeout(65000)
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const pages = [host, guest]
  const frames = new Map<Page, Lobby>()
  for (const p of pages)
    p.on('websocket', (socket) =>
      socket.on('framereceived', ({ payload }) => {
        if (typeof payload === 'string' && payload.startsWith('{'))
          frames.set(p, JSON.parse(payload))
      }),
    )
  await host.goto('/create')
  await host.getByLabel('Nickname').fill('Dhruv')
  await click(host, 'Create room')
  await host.locator('.gameCard').filter({ hasText: 'Word Grid' }).click()
  await click(host, 'Pick for the room')
  await expect(host.getByRole('button', { name: 'Start game' })).toBeDisabled()
  await guest.goto(host.url())
  await guest.getByLabel('Nickname').fill('Mira')
  await click(guest, 'Join room')
  await host.locator('.gridSizes button').first().click()
  await expect(guest.locator('.gridSizes button').first()).toHaveAttribute('aria-pressed', 'true')
  await host.locator('.gridSizes button').filter({ hasText: '16 × 16' }).click()
  await expect(guest.locator('.gridSizes [aria-pressed=true]')).toContainText('16 × 16')
  await host.screenshot({ path: info.outputPath('setup.png') })
  await click(host, 'Start game')
  for (const p of pages) await expect(p.locator('.letterTile:empty')).toHaveCount(256)
  const first = frames.get(host)!.grid!.players[0].name === 'Dhruv' ? host : guest
  const second = first === host ? guest : host
  await expect(second.locator('.letterTile:enabled')).toHaveCount(0)
  const status = await second.evaluate(
    async (roundId) =>
      (
        await fetch('/api/rooms/' + location.pathname.split('/').pop() + '/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'place',
            value: { index: 0, letter: 'a', move: 0 },
            roundId,
          }),
        })
      ).status,
    frames.get(second)!.grid!.id,
  )
  expect(status).toBe(403)
  async function move(p: Page, i: number, letter: string) {
    await p.locator('.letterTile').nth(i).click()
    const input = p.locator('#gridLetter')
    await expect(input).toBeFocused()
    await input.fill('5')
    await expect(p.getByRole('button', { name: 'Place letter' })).toBeDisabled()
    await input.fill(letter)
    await expect(input).toHaveValue(letter.toUpperCase())
    await click(p, 'Place letter')
    for (const q of pages) {
      await expect(q.locator('.letterTile').nth(i)).toHaveText(letter.toUpperCase())
      await expect(q.locator('.letterTile').nth(i)).toBeDisabled()
    }
  }
  await move(first, 116, 'a')
  await move(second, 117, 't')
  await move(first, 131, 'a')
  await move(second, 147, 'r')
  await move(first, 115, 'c')
  await expect(host.locator('.gridUpdate')).toContainText('CAT + CAR · +6')
  await expect(host.locator('.gridScore').first()).toHaveText('6')
  await guest.reload()
  await expect(guest.locator('.letterTile.filled')).toHaveCount(5)
  await expect(guest.locator('.gridUpdate')).toContainText('CAT + CAR')
  await expect(host.locator('.letterTile').last()).toBeInViewport({ ratio: 1 })
  await host.screenshot({ path: info.outputPath('desktop.png') })
  await guest.screenshot({ path: info.outputPath('phone.png'), fullPage: true })
  expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await click(guest, 'Words (4)')
  await expect(guest.locator('.gridWord')).toHaveCount(4)
  await click(guest, 'Back to game')
  await move(second, 255, 's')
  await expect
    .poll(() =>
      guest
        .locator('.letterTile')
        .last()
        .evaluate((tile) => tile.getBoundingClientRect().right <= innerWidth),
    )
    .toBe(true)
  await click(host, 'End game')
  await click(host, 'Return to lobby')
  await expect(guest.locator('.gameCard')).toHaveCount(8)
  await guest.close()
})

test('20×20 supports two-finger zoom, fit and touch placement at T20', async ({
  page: host,
  browser,
}, info) => {
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  await host.goto('/create')
  await host.getByLabel('Nickname').fill('Dhruv')
  await click(host, 'Create room')
  await host.locator('.gameCard').filter({ hasText: 'Word Grid' }).click()
  await click(host, 'Pick for the room')
  await phone.goto(host.url())
  await phone.getByLabel('Nickname').fill('Mira')
  await click(phone, 'Join room')
  await expect(host.locator('.gridSizes [aria-pressed=true]')).toContainText('16 × 16')
  await host.locator('.gridSizes button').filter({ hasText: '20 × 20' }).click()
  await expect(phone.locator('.gridSizes [aria-pressed=true]')).toContainText('400 turns')
  await phone.screenshot({ path: info.outputPath('sizes.png'), fullPage: true })
  await click(host, 'Start game')
  for (const p of [phone, host]) await expect(p.locator('.letterTile')).toHaveCount(400)
  if ((await host.locator('.gridTurn').innerText()).includes('Your turn')) {
    await host.locator('.letterTile').first().click()
    await host.locator('#gridLetter').fill('X')
    await click(host, 'Place letter')
  }
  await expect(phone.locator('.letterTile').last()).toBeEnabled()
  const session = await phone.context().newCDPSession(phone)
  const view = phone.locator('.gridScroll')
  const board = phone.locator('.letterBoard')
  const width = () => board.evaluate((el) => el.getBoundingClientRect().width)
  const box = (await view.boundingBox())!
  const x = Math.round(box.x + box.width / 2)
  const y = Math.round(box.y + box.height / 2)
  async function pinch(from: number, to: number) {
    for (let i = 0; i <= 5; i++) {
      const distance = from + ((to - from) * i) / 5
      await session.send('Input.dispatchTouchEvent', {
        type: i === 0 ? 'touchStart' : 'touchMove',
        touchPoints: [
          { x: x - distance, y, id: 1 },
          { x: x + distance, y, id: 2 },
        ],
      })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await expect(phone.getByText('Pinch to zoom')).toHaveCount(0)
  await expect(phone.getByRole('button', { name: /Zoom in|Zoom out|Fit board/ })).toHaveCount(0)
  const initial = await width()
  await pinch(120, 40)
  await expect.poll(width).toBeLessThan(initial)
  await expect.poll(width).toBeCloseTo(box.width, 0)
  await phone.screenshot({ path: info.outputPath('fit.png') })
  await pinch(45, 100)
  await expect.poll(width).toBeGreaterThan(box.width * 2)
  await expect(phone.getByRole('dialog')).toHaveCount(0)
  expect(await phone.evaluate(() => visualViewport?.scale)).toBe(1)
  await phone.screenshot({ path: info.outputPath('zoomed.png') })
  const scrollX = () => view.evaluate((el) => el.scrollLeft)
  const centered = await scrollX()
  expect(centered).toBeGreaterThan(0)
  for (let i = 0; i <= 5; i++) {
    await session.send('Input.dispatchTouchEvent', {
      type: i === 0 ? 'touchStart' : 'touchMove',
      touchPoints: [{ x: x + 60 - i * 24, y }],
    })
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(scrollX).toBeGreaterThan(centered)
  await expect(phone.getByRole('dialog')).toHaveCount(0)
  await pinch(120, 40)
  await expect.poll(width).toBeCloseTo(box.width, 0)
  await expect(phone.locator('.letterTile').last()).toBeInViewport({ ratio: 0.99 })
  await phone.locator('.letterTile').last().tap()
  await expect(phone.getByRole('dialog')).toHaveAccessibleName('Place at T20')
  await phone.locator('#gridLetter').fill('Z')
  await click(phone, 'Place letter')
  await expect(host.locator('.letterTile').last()).toHaveText('Z')
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await phone.close()
})

test('a full live board awards the win and a replay starts clean', async ({
  page: host,
  browser,
}) => {
  test.setTimeout(60000)
  const guest = await browser.newPage()
  let latest: Lobby | undefined
  host.on('websocket', (socket) =>
    socket.on('framereceived', ({ payload }) => {
      if (typeof payload === 'string' && payload.startsWith('{')) latest = JSON.parse(payload)
    }),
  )
  await host.goto('/create')
  await host.getByLabel('Nickname').fill('Dhruv')
  await click(host, 'Create room')
  await host.locator('.gameCard').filter({ hasText: 'Word Grid' }).click()
  await click(host, 'Pick for the room')
  await guest.goto(host.url())
  await guest.getByLabel('Nickname').fill('Mira')
  await click(guest, 'Join room')
  await host.locator('.gridSizes button').first().click()
  await expect(guest.locator('.gridSizes button').first()).toHaveAttribute('aria-pressed', 'true')
  await click(host, 'Start game')
  await expect(host.locator('.letterTile')).toHaveCount(64)
  const game = latest!.grid!
  const order = game.players.map((p) => (p.name === 'Dhruv' ? host : guest))
  async function submit(move: number, index: number, letter: string) {
    return order[move % 2].evaluate(
      async (data) =>
        (
          await fetch('/api/rooms/' + location.pathname.split('/').pop() + '/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          })
        ).status,
      { action: 'place', roundId: game.id, value: { move, index, letter } },
    )
  }
  expect(await submit(0, 0, 'A')).toBe(200)
  expect(await submit(1, 0, 'B')).toBe(409)
  expect(await submit(1, 1, 'T')).toBe(200)
  expect(await submit(0, 2, 'Q')).toBe(409)
  for (let i = 2; i < 64; i++) expect(await submit(i, i, 'Q')).toBe(200)
  await expect(guest.locator('.gridTurn')).toContainText(game.players[1].name + ' wins with 2!')
  await expect(guest.locator('.letterTile:enabled')).toHaveCount(0)
  await click(host, 'Play again')
  await expect(guest.locator('.letterTile:empty')).toHaveCount(64)
  await expect(guest.locator('.gridScore')).toHaveText(['0', '0'])
  await expect(guest.locator('.gridTitle')).toContainText('Words (0)')
  await guest.close()
})
