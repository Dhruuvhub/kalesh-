import { expect, test, type Page } from '@playwright/test'
import { beginTruths, nextTruths, settleTruths, truthsAction, truthsView } from '../worker/two-truths'

const seats = ['a', 'b', 'c'].map((id) => ({ id }))
const lines = ['I can ski.', 'I can surf.', 'I can fly.']
const begin = () =>
  beginTruths(
    seats.map((s) => s.id),
    1000,
  )

for (const seconds of [30, 60, 120]) {
  test(`each player gets ${seconds}s of guessing after the shared two minutes`, () => {
    const game = beginTruths(['a', 'b'], 1000, seconds)
    expect(game.deadline).toBe(121000)
    for (const id of game.players) truthsAction(game, id, 'submitStatements', lines, 2000)
    settleTruths(game, seats, 2000)
    const end = 2000 + seconds * 1000
    expect(game.deadline).toBe(end)
    settleTruths(game, seats, end - 1)
    expect(game.phase).toBe('guess')
    settleTruths(game, seats, end)
    expect(game.phase).toBe('reveal')
    nextTruths(game, end + 5000)
    expect(game.deadline).toBe(end + 5000 + seconds * 1000)
  })
}

test('private writing, two minute cutoff, late guesses and empty games', () => {
  const game = begin()
  expect(game.deadline).toBe(121000)
  for (const invalid of [
    null,
    ['one'],
    ['yes', 'YES ', 'no'],
    [1, 2, 3],
    ['', 'ok', 'no'],
    ['a'.repeat(101), 'b', 'c'],
  ])
    expect(truthsAction(game, 'a', 'submitStatements', invalid, 2000)).toBeTruthy()
  expect(truthsAction(game, 'late', 'submitStatements', lines, 2000)).toBeTruthy()
  expect(truthsAction(game, 'a', 'submitStatements', lines, 2000)).toBeUndefined()
  expect(truthsAction(game, 'a', 'submitStatements', lines, 3000)).toBeTruthy()
  settleTruths(game, seats, 120999)
  for (const { id } of seats) {
    const view = truthsView(game, id, 120999)
    expect(view.phase).toBe('write')
    expect(view.submitted).toBe(id === 'a')
    expect(JSON.stringify(view)).not.toContain('I can')
  }
  expect(truthsAction(game, 'b', 'submitStatements', lines, 121000)).toBeTruthy()
  settleTruths(game, seats, 121000)
  expect(game.phase).toBe('guess')
  expect(game.deadline).toBe(151000)
  expect(nextTruths(game, 122000)).toBeTruthy()
  const guess = game.entries[0].statements.indexOf(lines[2])
  for (const id of ['a', 'late'])
    expect(truthsAction(game, id, 'guessLie', guess, 130000)).toBeTruthy()
  for (const bad of [null, -1, 1.5, 3, '1'])
    expect(truthsAction(game, 'b', 'guessLie', bad, 130000)).toBeTruthy()
  expect(truthsAction(game, 'b', 'guessLie', guess, 130000)).toBeUndefined()
  expect(truthsAction(game, 'b', 'guessLie', 1, 130001)).toBeTruthy()
  const hidden = truthsView(game, 'c', 130001)
  expect(hidden.lie).toBeUndefined()
  expect(hidden.guess).toBeUndefined()
  expect(hidden.counts).toBeUndefined()
  expect(hidden.scores).toBeUndefined()
  expect(truthsAction(game, 'c', 'guessLie', guess, 151000)).toBeTruthy()
  settleTruths(game, seats, 151000)
  settleTruths(game, seats, 151001)
  expect(truthsView(game, 'b', 151001).lie).toBe(guess)
  expect(game.scores).toEqual({ a: 0, b: 1, c: 0 })
  expect(nextTruths(game, 160000)).toBeUndefined()
  expect(game.phase).toBe('done')
  expect(game.entries).toHaveLength(0)
  const empty = begin()
  settleTruths(empty, seats, 121000)
  expect(empty.phase).toBe('done')
  expect(truthsView(empty, 'a', 121000).total).toBe(0)
})

test('permanent departures skip unused statements and cannot stall the game', () => {
  const game = begin()
  for (const { id } of seats) truthsAction(game, id, 'submitStatements', lines, 2000)
  settleTruths(game, seats, 2000)
  expect(game.phase).toBe('guess')
  const old = game.id
  settleTruths(game, seats.slice(1), 3000)
  expect(game.id).not.toBe(old)
  expect(truthsView(game, 'b', 3000)).toMatchObject({ author: 'b', number: 1, total: 2 })
  expect(settleTruths(game, seats.slice(2), 4000)).toBe(false)
})

test('each player sees just the active set and only correct guesses earn points', () => {
  const game = begin()
  for (const { id } of seats) {
    const personal = lines.map((s) => id + ' wrote ' + s)
    expect(truthsAction(game, id, 'submitStatements', personal, 2000)).toBeUndefined()
  }
  settleTruths(game, seats, 2000)
  const index = game.entries[0].lie
  truthsAction(game, 'b', 'guessLie', (index + 1) % 3, 2001)
  for (const id of ['a', 'b', 'c', 'spectator']) {
    const view = truthsView(game, id, 2002)
    expect(JSON.stringify(view)).not.toMatch(/[bc] wrote/)
    expect(view.lie).toBeUndefined()
    expect(view.guess).toBe(id === 'b' ? (index + 1) % 3 : undefined)
  }
  truthsAction(game, 'c', 'guessLie', index, 2003)
  settleTruths(game, seats, 2003)
  expect(game.phase).toBe('reveal')
  expect(game.scores).toEqual({ a: 0, b: 0, c: 1 })
  nextTruths(game, 3000)
  expect(truthsView(game, 'a', 3000)).toMatchObject({ author: 'b', number: 2, responses: 0 })
  expect(JSON.stringify(game)).not.toContain('a wrote')
})

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
test('three players write, guess in turn, reveal, score and replay on desktop and phone', async ({
  page: host,
  browser,
}, info) => {
  test.setTimeout(60000)
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const third = await browser.newPage()
  const pages = [host, phone, third]
  const names = ['Ravi', 'Mira', 'Kai']
  await host.goto('/create')
  await host.getByLabel('Nickname').fill(names[0])
  await click(host, 'Create room')
  await expect(host.locator('.gameCard')).toHaveCount(8)
  await host.screenshot({ path: info.outputPath('games.png'), fullPage: true })
  await host.locator('.gameCard').filter({ hasText: 'Two Truths and a Lie' }).click()
  await click(host, 'Pick for the room')
  await expect(host.getByRole('button', { name: 'Start game' })).toBeDisabled()
  const timer = host.getByRole('group', { name: 'Guessing time' })
  await expect(timer.locator('[aria-pressed=true]')).toHaveText('30 sec')
  for (const [i, p] of pages.entries()) {
    if (!i) continue
    await p.goto(host.url())
    await p.getByLabel('Nickname').fill(names[i])
    await click(p, 'Join room')
    await expect(p.locator('.truthSteps')).toBeVisible()
  }
  const setTime = (p: Page, seconds: number) =>
    p.evaluate(async (value) => {
      const response = await fetch('/api/rooms/' + location.pathname.split('/').pop() + '/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'guessSeconds', value }),
      })
      return response.status
    }, seconds)
  await expect(phone.getByRole('group', { name: 'Guessing time' })).toHaveCount(0)
  expect(await setTime(phone, 60)).toBe(403)
  expect(await setTime(host, 45)).toBe(400)
  await click(host, '2 min')
  await expect(phone.locator('.packOptions b')).toHaveText('2 min')
  await click(host, '1 min')
  await expect(third.locator('.packOptions b')).toHaveText('1 min')
  await host.reload()
  await expect(timer.locator('[aria-pressed=true]')).toHaveText('1 min')
  await host.setViewportSize({ width: 390, height: 844 })
  await host.screenshot({ path: info.outputPath('timer.png'), fullPage: true })
  await click(host, 'Start game')
  await expect(phone.getByRole('timer')).toHaveText(/2:00|1:5\d/)
  expect(await setTime(host, 120)).toBe(409)
  await phone.screenshot({ path: info.outputPath('write.png'), fullPage: true })
  for (const [i, p] of pages.entries()) {
    await expect(p.getByRole('button', { name: 'Lock statements' })).toBeDisabled()
    for (const [j, label] of ['Truth 1', 'Truth 2', 'Lie'].entries())
      await p.getByLabel(label, { exact: true }).fill(names[i] + ' says ' + lines[j])
    await click(p, 'Lock statements')
    if (i < 2) await expect(p.getByText('Statements locked')).toBeVisible()
  }
  for (const [i, author] of pages.entries()) {
    await expect(author.locator('.truthBanner')).toContainText('Your turn')
    await expect(author.getByRole('timer')).toHaveText(/1:00|0:5\d/)
    await expect(author.locator('button.truthLine')).toHaveCount(0)
    for (const p of pages) {
      if (p === author) continue
      await expect(p.locator('button.truthLine')).toHaveCount(3)
      await expect(p.locator('.truthLine.lie')).toHaveCount(0)
      const lie = p.locator('button.truthLine').filter({ hasText: names[i] + ' says ' + lines[2] })
      await lie.click()
      await expect(p.locator('.truthLine.truth')).toHaveCount(2)
      if (i === 0 && p === phone) await phone.screenshot({ path: info.outputPath('guess.png') })
      await click(p, 'Lock guess')
      if (i === 0 && p === phone) {
        await expect(p.getByText(/Guess locked/)).toBeVisible()
        await p.reload()
        await expect(p.getByText(/Guess locked/)).toBeVisible()
        await expect(p.locator('.truthLine.lie')).toContainText(lines[2])
      }
    }
    for (const p of pages) {
      await expect(p.locator('.truthLine.lie')).toContainText('2 votes')
      await expect(p.locator('.truthLine.lie')).toContainText(lines[2])
      if (p !== author) await expect(p.locator('.truthBanner')).toContainText('+1 point')
    }
    if (i === 0) await phone.screenshot({ path: info.outputPath('reveal.png') })
    await click(host, i === 2 ? 'See scores' : 'Next player')
  }
  for (const p of pages)
    await expect(p.locator('.truthScore b')).toHaveText(['2 points', '2 points', '2 points'])
  await click(host, 'Play again')
  await expect(phone.getByLabel('Truth 1')).toHaveValue('')
  await click(phone, 'Rules')
  await expect(phone.getByRole('dialog')).toContainText('1 min to guess')
  await click(phone, 'Back to game')
  await click(host, 'End game')
  await click(host, 'Return to lobby')
  await expect(phone.locator('.gameCard')).toHaveCount(8)
  await phone.close()
  await third.close()
})
