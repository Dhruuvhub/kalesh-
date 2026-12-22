import { type GridState, type Nominee } from '../src/shared'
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

function fullWord({ size, cells }: GridState, index: number, vertical: boolean) {
  const step = vertical ? size : 1
  const offset = vertical ? Math.floor(index / size) : index % size
  const first = index - offset * step
  const last = first + (size - 1) * step
  let start = index
  while (start > first && cells[start - step]) start -= step
  let word = ''
  for (let i = start; i <= last && cells[i]; i += step) word += cells[i]!.letter
  return word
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
  const found = new Set([fullWord(grid, index, false), fullWord(grid, index, true)])
  for (const word of found) {
    if (!isWord(word)) continue
    if (grid.words.some((entry) => entry.word === word)) {
      repeats.push(word)
      continue
    }
    grid.words.push({ word, by })
    scored.push(word)
    grid.players[by].score += word.length
  }
  grid.last = { index, scored, repeats }
  grid.moves++
  grid.current = grid.moves === grid.cells.length ? -1 : (by + 1) % grid.players.length
  if (grid.current === -1) {
    const finalists = grid.players
      .map((_, i) => i)
      .filter((i) => seats.some((s) => s.id === grid.players[i].id))
    const high = Math.max(...finalists.map((i) => grid.players[i].score))
    grid.winners = finalists.filter((i) => grid.players[i].score === high)
  }
}
