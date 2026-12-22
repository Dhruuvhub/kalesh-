import { claimWord, votesNeeded, type GridReview, type GridState, type Nominee } from '../src/shared'
import dictionary from './words.json' with { type: 'json' }

const words: Record<string, string> = dictionary.words

export function isWord(word: string) {
  return word.length >= 2 && !!words[word.slice(0, 2)]?.includes(' ' + word + ' ')
}

export function beginGrid(seats: Pick<Nominee, 'id' | 'name'>[], size: number): GridState {
  const players = seats.map(({ id, name }, color) => ({ id, name, color, score: 0 }))
  const start = Math.floor(Math.random() * players.length)
  return {
    id: crypto.randomUUID(),
    size,
    players: [...players.slice(start), ...players.slice(0, start)],
    current: 0,
    moves: 0,
    cells: Array(size * size).fill(null),
    words: [],
  }
}

// Preserve indices so a departed player's letters and scores keep their original owner.
export function reconcileGrid(grid: GridState, seats: { id: string }[]) {
  if (grid.current === -1) return true
  const present = new Set(seats.map((s) => s.id))
  if (grid.players.filter((p) => present.has(p.id)).length < 2) return false
  while (!present.has(grid.players[grid.current].id))
    grid.current = (grid.current + 1) % grid.players.length
  return true
}

function occupiedLine({ size, cells }: GridState, index: number, vertical: boolean) {
  const step = vertical ? size : 1
  const offset = vertical ? Math.floor(index / size) : index % size
  const first = index - offset * step
  const last = first + (size - 1) * step
  let start = index
  while (start > first && cells[start - step]) start -= step
  const tiles = []
  for (let i = start; i <= last && cells[i]; i += step) tiles.push(i)
  return tiles
}

function longestWord(grid: GridState, tiles: number[], index: number, used: Set<string>) {
  const line = tiles.map((i) => grid.cells[i]!.letter).join('')

  // Only windows containing the new tile can score. Stop at the first valid length,
  // even when every word of that length has already scored.
  const pivot = tiles.indexOf(index)
  for (let length = line.length; length >= 2; length--) {
    const left = Math.max(0, pivot - length + 1)
    const right = Math.min(pivot, line.length - length)
    let repeat: { word: string; tiles: number[] } | undefined
    for (let from = left; from <= right; from++) {
      const word = line.slice(from, from + length)
      if (!isWord(word)) continue
      const match = { word, tiles: tiles.slice(from, from + length) }
      if (!used.has(word)) return match
      repeat ??= match
    }
    if (repeat) return repeat
  }
}

export function placeLetter(
  grid: GridState,
  id: string,
  value: unknown,
  seats: { id: string }[] = grid.players,
) {
  const by = grid.current
  if (grid.players[by]?.id !== id) return 'Wait for your turn.'
  if (!value || typeof value !== 'object') return 'Choose a square and a letter.'
  const { index, letter, move } = value as Record<string, unknown>
  if (move !== grid.moves) return 'The board changed. Pick a square again.'
  if (typeof index !== 'number' || !Number.isInteger(index) || grid.cells[index] !== null)
    return 'Choose an empty square.'
  if (typeof letter !== 'string' || !/^[a-zA-Z]$/.test(letter)) return 'Enter one letter from A to Z.'
  grid.cells[index] = { letter: letter.toUpperCase(), by }
  const scored: string[] = []
  const repeats: string[] = []
  const lines: number[][] = []
  const used = new Set(grid.words.map((entry) => entry.word))
  for (const vertical of [false, true]) {
    const line = occupiedLine(grid, index, vertical)
    if (line.length < 2) continue
    const match = longestWord(grid, line, index, used)
    if (!match) {
      lines.push(line)
      continue
    }
    const { word, tiles } = match
    if (scored.includes(word) || repeats.includes(word)) continue
    if (used.has(word)) {
      repeats.push(word)
      continue
    }
    used.add(word)
    grid.words.push({ word, by, tiles })
    scored.push(word)
    grid.players[by].score += word.length
  }
  // Snapshot the original lines. Subsequent turns must not add letters to a claim.
  grid.claims = (grid.claims ?? []).filter((c) => c.by !== by)
  if (lines.length) grid.claims.push({ by, index, lines })
  grid.verdict = undefined
  grid.last = { index, scored, repeats }
  grid.moves++
  grid.current = grid.moves === grid.cells.length ? -1 : (by + 1) % grid.players.length
  if (grid.current === -1) {
    grid.finalists = grid.players
      .map((_, i) => i)
      .filter((i) => seats.some((s) => s.id === grid.players[i].id))
    updateWinners(grid)
  }
}

function updateWinners(grid: GridState) {
  if (!grid.finalists) return
  const high = Math.max(...grid.finalists.map((i) => grid.players[i].score))
  grid.winners = grid.finalists.filter((i) => grid.players[i].score === high)
}

// The electorate stays fixed for the life of each ballot, including reconnects.
export function settleReviews(grid: GridState, now: number) {
  if (!grid.reviews?.length) return
  grid.reviews = grid.reviews.filter((review) => {
    const needed = votesNeeded(review)
    const passed = review.yes.length >= needed
    if (!passed && review.voters.length - review.no.length >= needed && now < review.deadline)
      return true
    const { word, by, tiles, kind } = review
    const entry = grid.words.find((w) => w.word === word)
    const player = grid.players[by]
    if (kind === 'add') {
      if (passed && !entry) {
        grid.words.push({ word, by, tiles, decision: 'approved' })
        player.score += word.length
        if (grid.last && tiles.includes(grid.last.index)) grid.last.scored.push(word)
        grid.verdict = word + ' approved · ' + player.name + ' +' + word.length
      } else grid.verdict = word + ' wasn’t approved · No score change'
    } else if (kind === 'appeal' && entry?.decision === 'removed' && entry.by === by) {
      // Restore the original score once, without creating a second word entry.
      entry.decision = passed ? 'restored' : 'denied'
      if (passed) {
        player.score += word.length
        if (grid.last && tiles.includes(grid.last.index)) grid.last.scored.push(word)
        grid.verdict = word + ' restored · ' + player.name + ' +' + word.length
      } else grid.verdict = word + ' appeal unsuccessful · No score change'
    } else if (kind === 'remove' && entry && !entry.decision) {
      entry.decision = passed ? 'removed' : 'kept'
      if (passed) {
        player.score -= word.length
        if (grid.last) grid.last.scored = grid.last.scored.filter((s) => s !== word)
        grid.verdict = word + ' removed · ' + player.name + ' −' + word.length
      } else grid.verdict = word + ' kept · No score change'
    }
    updateWinners(grid)
    return false
  })
}

export function reviewAction(
  grid: GridState,
  id: string,
  action: 'claimWord' | 'challengeWord' | 'appealWord' | 'reviewVote',
  value: unknown,
  online: string[],
  now: number,
) {
  const me = grid.players.findIndex((p) => p.id === id)
  if (me < 0 || !online.includes(id)) return 'Only connected players can review words.'
  if (!value || typeof value !== 'object') return 'Check your review.'
  const data = value as Record<string, unknown>
  const reviews = grid.reviews ?? []
  // Two players can tap × before either receives the first broadcast.
  const challenge =
    action === 'challengeWord'
      ? reviews.find((r) => r.kind === 'remove' && r.word === data.word)
      : undefined
  if (action === 'reviewVote' || challenge) {
    const poll = challenge ?? reviews.find((r) => r.id === data.id)
    if (!poll || poll.deadline <= now) return 'Voting has ended.'
    if (!poll.voters.includes(me)) return 'You cannot vote on this word.'
    if (poll.yes.includes(me) || poll.no.includes(me)) return 'Your vote is already in.'
    if (!challenge && typeof data.yes !== 'boolean') return 'Choose a vote.'
    const votes = challenge || data.yes ? poll.yes : poll.no
    votes.push(me)
  } else {
    let proposal: Pick<GridReview, 'word' | 'tiles' | 'by' | 'kind'>
    if (action === 'claimWord') {
      const claim = grid.claims?.find((c) => c.by === me && c.index === data.index)
      if (!claim || !Array.isArray(data.tiles) || !data.tiles.every(Number.isInteger))
        return 'Select a word from your most recent move.'
      const match = claimWord(grid, claim, data.tiles)
      if (!match) return 'Select consecutive squares through your letter, across or down.'
      if (grid.words.some((w) => w.word === match.word)) return 'That word has already scored.'
      proposal = { ...match, by: me, kind: 'add' }
    } else if (action === 'appealWord') {
      const entry = grid.words.find((w) => w.word === data.word)
      if (entry?.decision !== 'removed' || entry.by !== me)
        return 'Only the original scorer can appeal a removed word once.'
      proposal = { word: entry.word, tiles: entry.tiles ?? [], by: me, kind: 'appeal' }
    } else {
      const entry = grid.words.find((w) => w.word === data.word)
      if (!entry || entry.decision || entry.by === me) return 'You cannot challenge this word.'
      proposal = { word: entry.word, tiles: entry.tiles ?? [], by: entry.by, kind: 'remove' }
    }
    if (reviews.some((r) => r.word === proposal.word)) return 'This word is already under review.'
    const voters = grid.players
      .map((_, i) => i)
      .filter((i) => i !== proposal.by && online.includes(grid.players[i].id))
    if (!voters.length) return 'Wait for another player to reconnect.'
    if (proposal.kind === 'add') grid.claims = grid.claims?.filter((c) => c.by !== me)
    reviews.push({
      ...proposal,
      id: crypto.randomUUID(),
      voters,
      yes: proposal.kind === 'remove' ? [me] : [],
      no: [],
      deadline: now + 30000,
    })
    grid.reviews = reviews
    grid.verdict = undefined
  }
  settleReviews(grid, now)
}
