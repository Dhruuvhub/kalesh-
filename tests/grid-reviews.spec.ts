import { expect, test, type Page } from '@playwright/test'
import { beginGrid, placeLetter, reviewAction, settleReviews } from '../worker/grid'

function board(n: number) {
  const g = beginGrid(
    Array.from({ length: n }, (_, i) => ({ name: 'P' + i, id: String(i) })),
    8,
  )
  const ids = g.players.map((p) => p.id)
  const submit = (
    player: number,
    action: Parameters<typeof reviewAction>[2],
    data: unknown,
    now = 1000,
  ) => reviewAction(g, ids[player] ?? 'late', action, data, [...ids, 'late'], now)
  return {
    g,
    submit,
    put(index: number, letter: string) {
      expect(placeLetter(g, ids[g.current], { index, letter, move: g.moves })).toBeUndefined()
    },
    vote(i: number, yes = true) {
      return submit(i, 'reviewVote', { id: g.reviews?.[0]?.id, yes })
    },
    challenge(i: number, word: string) {
      return submit(i, 'challengeWord', { word })
    },
    appeal(i: number, word: string) {
      return submit(i, 'appealWord', { word })
    },
    claim(i: number, index: number, tiles: number[]) {
      return submit(i, 'claimWord', { index, tiles })
    },
  }
}

test('missed words are tied to the owner and original tiles, with one strict majority vote per peer', () => {
  const { g, put, submit, claim, vote } = board(4)
  put(0, 'X')
  put(1, 'Q')
  put(2, 'Z')
  for (const tiles of [[0], [1, 1], [0, 2], [1, 2], [0, 1, 2], [1, 9], [1, -1], [1, 1.5]])
    expect(claim(1, 1, tiles)).toBeTruthy()
  expect(claim(2, 1, [0, 1])).toBeTruthy()
  expect(claim(1, 1, [1, 0])).toBeUndefined()
  expect(g.reviews?.[0].word).toBe('XQ')
  expect(claim(1, 1, [0, 1])).toBeTruthy()
  const poll = g.reviews![0]
  expect(vote(1)).toBeTruthy()
  expect(vote(99)).toBeTruthy()
  expect(vote(0)).toBeUndefined()
  expect(vote(0)).toBeTruthy()
  expect(g.players[1].score).toBe(0)
  put(24, 'O')
  expect(vote(2)).toBeUndefined()
  expect(g.players[1].score).toBe(2)
  expect(g.last?.scored).toEqual([])
  expect(g.reviews).toEqual([])
  expect(submit(3, 'reviewVote', { id: poll.id, yes: true })).toBeTruthy()
  expect(g.players[1].score).toBe(2)
})

test('ties and expired votes leave scores unchanged, and a new move replaces the previous offer', () => {
  const { g, put, claim, vote, challenge, submit } = board(3)
  put(0, 'X')
  put(1, 'Q')
  expect(claim(1, 1, [0, 1])).toBeUndefined()
  expect(vote(0)).toBeUndefined()
  expect(vote(2, false)).toBeUndefined()
  expect(g.players[1].score).toBe(0)
  put(16, 'A')
  put(17, 'T')
  expect(challenge(1, 'AT')).toBeUndefined()
  const poll = g.reviews![0]
  expect(submit(2, 'reviewVote', { id: poll.id, yes: true }, poll.deadline)).toBeTruthy()
  settleReviews(g, poll.deadline)
  expect(g.reviews).toEqual([])
  expect(g.players[0].score).toBe(2)
  expect(challenge(1, 'AT')).toBeTruthy()
  put(18, 'Q')
  put(40, 'Z')
  put(43, 'Q')
  put(47, 'L')
  expect(claim(1, 18, [17, 18])).toBeTruthy()
})

test('only the disputed automatic score is removed and a removed spelling stays used', () => {
  const { g, put, challenge, vote } = board(4)
  put(1, 'A')
  put(2, 'T')
  put(8, 'A')
  put(16, 'R')
  put(0, 'C')
  expect(g.players[0].score).toBe(6)
  expect(challenge(0, 'CAT')).toBeTruthy()
  expect(challenge(99, 'CAT')).toBeTruthy()
  expect(challenge(2, 'CAT')).toBeUndefined()
  expect(g.players[0].score).toBe(6)
  expect(vote(2)).toBeTruthy()
  expect(vote(0)).toBeTruthy()
  expect(vote(3)).toBeUndefined()
  expect(g.players[0].score).toBe(3)
  expect(g.last?.scored).toEqual(['CAR'])
  expect(g.cells[0]?.letter).toBe('C')
  expect(challenge(1, 'CAT')).toBeTruthy()
  put(40, 'C')
  put(41, 'A')
  put(42, 'T')
  expect(g.last?.repeats).toEqual(['CAT'])
})

test('the other player alone decides in a pair, including a final score correction', () => {
  const { g, put, challenge, vote, claim } = board(2)
  put(0, 'B')
  put(1, 'A')
  for (let i = 2; i < 64; i++) put(i, 'Q')
  expect(g.winners).toEqual([1])
  expect(challenge(0, 'BA')).toBeUndefined()
  expect(g.winners).toEqual([0, 1])
  expect(claim(1, 63, [63, 55])).toBeUndefined()
  expect(vote(0)).toBeUndefined()
  expect(g.winners).toEqual([1])
  expect(g.players[1].score).toBe(2)
  expect(challenge(0, 'QQ')).toBeTruthy()
})

test('only the scorer can open one appeal and a fresh majority restores only that word', () => {
  const { g, put, challenge, appeal, vote, submit } = board(4)
  put(1, 'A')
  put(2, 'T')
  put(8, 'A')
  put(16, 'R')
  put(0, 'C')
  expect(appeal(0, 'CAT')).toBeTruthy()
  expect(challenge(1, 'CAT')).toBeUndefined()
  const old = g.reviews![0].id
  expect(vote(2)).toBeUndefined()
  expect(g.players[0].score).toBe(3)
  expect(appeal(2, 'CAT')).toBeTruthy()
  expect(appeal(99, 'CAT')).toBeTruthy()
  expect(appeal(0, 'CAT')).toBeUndefined()
  expect(appeal(0, 'CAT')).toBeTruthy()
  const poll = g.reviews![0]
  expect(poll.tiles).toEqual([0, 1, 2])
  expect(poll.voters).toEqual([1, 2, 3])
  expect(poll.yes).toEqual([])
  expect(vote(0)).toBeTruthy()
  expect(submit(2, 'reviewVote', { id: old, yes: true })).toBeTruthy()
  expect(vote(1)).toBeUndefined()
  expect(vote(1)).toBeTruthy()
  expect(g.players[0].score).toBe(3)
  expect(vote(2)).toBeUndefined()
  expect(g.players[0].score).toBe(6)
  expect(g.last?.scored).toEqual(['CAR', 'CAT'])
  expect(g.words.filter((w) => w.word === 'CAT')).toHaveLength(1)
  expect(submit(3, 'reviewVote', { id: poll.id, yes: true })).toBeTruthy()
  expect(appeal(0, 'CAT')).toBeTruthy()
  expect(challenge(2, 'CAT')).toBeTruthy()
  expect(g.players[0].score).toBe(6)
})

test('appeals expire or fail without a majority and cannot be repeated', () => {
  for (const expire of [false, true]) {
    const { g, put, challenge, appeal, vote } = board(3)
    put(0, 'B')
    put(1, 'A')
    challenge(0, 'BA')
    vote(2)
    expect(appeal(1, 'BA')).toBeUndefined()
    vote(0)
    if (expire) settleReviews(g, g.reviews![0].deadline)
    else vote(2, false)
    expect(g.reviews).toHaveLength(0)
    expect(g.words[0].decision).toBe('denied')
    expect(g.players[1].score).toBe(0)
    expect(g.last?.scored).toEqual([])
    expect(appeal(1, 'BA')).toBeTruthy()
  }
})

test('a later appeal updates the final winner without changing the last move', () => {
  const { g, put, challenge, appeal, vote } = board(2)
  put(0, 'B')
  put(1, 'A')
  challenge(0, 'BA')
  for (let i = 2; i < 64; i++) put(i, 'Q')
  expect(g.winners).toEqual([0, 1])
  expect(appeal(1, 'BA')).toBeUndefined()
  expect(vote(0)).toBeUndefined()
  expect(g.winners).toEqual([1])
  expect(g.last?.scored).toEqual([])
  expect(g.players[1].score).toBe(2)
})

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
test('live tile selection, approval across a reload and the red cross on a phone', async ({
  page: host,
  browser,
}, info) => {
  test.setTimeout(60000)
  await host.goto('/create')
  await host.getByLabel('Nickname').fill('Zepic')
  await click(host, 'Create room')
  await host.locator('.gameCard').filter({ hasText: 'Word Grid' }).click()
  await click(host, 'Pick for the room')
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await phone.goto(host.url())
  await phone.getByLabel('Nickname').fill('Ashu')
  await click(phone, 'Join room')
  await click(host, 'Start game')
  for (const p of [host, phone]) await expect(p.locator('.letterTile')).toHaveCount(256)
  const first = (await host.locator('.letterTile').first().isEnabled()) ? host : phone
  const second = first === host ? phone : host
  async function move(p: Page, i: number, letter: string) {
    await p.locator('.letterTile').nth(i).click()
    await p.locator('#gridLetter').fill(letter)
    await click(p, 'Place letter')
    for (const client of [host, phone])
      await expect(client.locator('.letterTile').nth(i)).toHaveText(letter)
  }
  await move(first, 32, 'X')
  await move(second, 33, 'Q')
  await expect(second.getByRole('dialog', { name: 'Did we miss a word?' })).toBeVisible()
  await expect(first.getByRole('dialog')).toHaveCount(0)
  await second.screenshot({ path: info.outputPath('prompt.png') })
  await click(second, 'Not now')
  await expect(second.getByRole('button', { name: 'Select tiles' })).toBeInViewport()
  await click(second, 'Select tiles')
  await second.locator('.letterTile').nth(32).click()
  await expect(second.locator('.gridClaim')).toContainText('XQ · +2')
  await click(second, 'Ask for approval')
  await expect(first.locator('.gridBallot')).toContainText('XQ')
  await expect(second.getByRole('button', { name: 'Approve' })).toHaveCount(0)
  await first.reload()
  await expect(first.locator('.marked')).toHaveCount(2)
  await phone.screenshot({ path: info.outputPath('review.png'), fullPage: true })
  await click(first, 'Approve')
  for (const p of [host, phone]) await expect(p.locator('.gridVerdict')).toContainText('XQ approved')
  await move(first, 64, 'B')
  await move(second, 65, 'A')
  await expect(first.locator('.gridScore').first()).toHaveText('4')
  await expect(second.locator('.gridCross')).toHaveCount(0)
  await click(first, 'Disagree with BA')
  await expect(first.getByRole('button', { name: 'Appeal BA' })).toHaveCount(0)
  await expect(second.getByRole('button', { name: 'Appeal BA' })).toBeInViewport()
  await second.screenshot({ path: info.outputPath('appeal.png') })
  await click(second, 'Later')
  for (const p of [host, phone]) {
    await expect(p.locator('.gridVerdict')).toContainText('BA removed')
    await expect(p.locator('.gridScore').first()).toHaveText('2')
    await expect(p.locator('.gridUpdate')).toContainText('+0')
    await expect(p.locator('.letterTile').nth(65)).toHaveText('A')
    await click(p, 'Words (1)')
    await expect(p.locator('dialog s')).toHaveText('BA')
    await click(p, 'Back to game')
  }
  await click(second, 'Words (1)')
  await click(second, 'Appeal BA')
  await expect(first.locator('.gridBallot')).toContainText('Restore BA')
  await expect(second.getByRole('button', { name: 'Approve' })).toHaveCount(0)
  await first.reload()
  await expect(first.locator('.marked')).toHaveCount(2)
  await click(first, 'Approve')
  for (const p of [host, phone]) {
    await expect(p.locator('.gridVerdict')).toContainText('BA restored')
    await expect(p.locator('.gridScore').first()).toHaveText('4')
    await expect(p.locator('.gridUpdate')).toContainText('BA · +2')
    await click(p, 'Words (2)')
    await expect(p.locator('.gridWord')).toHaveCount(2)
    await expect(p.locator('dialog s')).toHaveCount(0)
    await expect(p.getByRole('button', { name: 'Appeal BA' })).toHaveCount(0)
  }
  await phone.close()
})

test('three devices require both peers, even if two red crosses arrive together', async ({
  page: host,
  browser,
}) => {
  test.setTimeout(55000)
  const pages = [
    host,
    await browser.newPage(),
    await browser.newPage({ viewport: { width: 375, height: 800 } }),
  ]
  await host.goto('/create')
  await host.getByLabel('Nickname').fill('Alex')
  await click(host, 'Create room')
  await host.locator('.gameCard').filter({ hasText: 'Word Grid' }).click()
  await click(host, 'Pick for the room')
  for (const [i, p] of pages.entries()) {
    if (!i) continue
    await p.goto(host.url())
    await p.getByLabel('Nickname').fill('Friend ' + i)
    await click(p, 'Join room')
    await expect(host.locator('.gridOrder li')).toHaveCount(i + 1)
  }
  await click(host, 'Start game')
  for (const p of pages) await expect(p.locator('.letterTile')).toHaveCount(256)
  async function play(i: number, letter: string) {
    const p =
      pages[
        (await Promise.all(pages.map((q) => q.locator('.letterTile').nth(i).isEnabled()))).indexOf(true)
      ]
    await p.locator('.letterTile').nth(i).click()
    await p.locator('#gridLetter').fill(letter)
    await click(p, 'Place letter')
    for (const q of pages) await expect(q.locator('.letterTile').nth(i)).toHaveText(letter)
    return p
  }
  await play(0, 'X')
  const claimant = await play(1, 'Q')
  await click(claimant, 'Select tiles')
  await claimant.locator('.letterTile').first().click()
  await click(claimant, 'Ask for approval')
  const others = pages.filter((p) => p !== claimant)
  await click(others[0], 'Approve')
  await expect(claimant.locator('.gridBallot')).toContainText('1 of 2')
  await expect(claimant.locator('.gridScore').first()).toHaveText('0')
  await click(others[1], 'Approve')
  await expect(claimant.locator('.gridScore').first()).toHaveText('2')
  await play(32, 'B')
  const scorer = await play(33, 'A')
  await Promise.all(pages.filter((p) => p !== scorer).map((p) => click(p, 'Disagree with BA')))
  for (const p of pages) {
    await expect(p.locator('.gridVerdict')).toContainText('BA removed')
    await expect(p.locator('.gridScore')).toHaveText(['2', '0', '0'])
  }
  await click(scorer, 'Appeal BA')
  const peers = pages.filter((p) => p !== scorer)
  await click(peers[0], 'Approve')
  await expect(scorer.locator('.gridBallot')).toContainText('1 of 2')
  await click(peers[1], 'Reject')
  await expect(scorer.locator('.gridVerdict')).toContainText('BA appeal unsuccessful')
  await expect(scorer.locator('.gridScore')).toHaveText(['2', '0', '0'])
  await expect(scorer.getByRole('button', { name: 'Appeal BA' })).toHaveCount(0)
  await Promise.all(pages.slice(1).map((p) => p.close()))
})
