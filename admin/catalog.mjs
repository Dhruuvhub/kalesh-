import { createHash, randomUUID } from 'node:crypto'
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { templateError } from '../src/prompt-template.ts'

// Resolve every editable list from our own manifest. Requests never supply a file or object path.
export const files = [
  'worker/truth-prompts.json',
  'worker/voting-prompts.json',
  'src/card-ideas.json',
  ...['duo', 'trio', 'crew', 'party'].map((name) => 'question-packs/' + name + '.json'),
  'question-packs/custom.json',
]
const games = { never: 1, likely: 2, rather: 3, confessions: 4, hotSeat: 5 }
export class InputError extends Error {}
function check(condition, message) {
  if (!condition) throw new InputError(message)
}
export function catalog(root) {
  const sources = files.map((path) => JSON.parse(readFileSync(join(root, path), 'utf8')))
  const decks = []
  for (const [file, source] of sources.entries()) {
    const custom = files[file] === 'question-packs/custom.json'
    for (const [key, levels] of Object.entries(source.prompts ?? source)) {
      const group = custom ? key : file < 3 ? 'Standard' : ['Duo', 'Trio', 'Crew', 'Party'][file - 3]
      const genre = custom ? 'Spicy' : key
      for (const [level, bucket] of Object.entries(levels)) {
        const add = (game, entries, kind = '', place = '') => {
          const id = [file, key, level, game, kind, place].join('/')
          const revision = createHash('sha256').update(JSON.stringify(entries)).digest('hex')
          const minimum = file >= 3 ? 0 : game >= 1 && game <= 3 ? 10 : 2
          decks.push({ id, revision, game, genre, level, group, kind, place, minimum, entries, custom })
        }
        if (file === 0) {
          for (const place of ['together', 'call'])
            for (const kind of ['truth', 'dare']) add(0, bucket[place][kind], kind, place)
        }
        if (custom) {
          for (const kind of ['truth', 'dare'])
            for (const place of ['either', 'together', 'call']) add(0, bucket[kind][place], kind, place)
        } else if (file >= 3) {
          add(0, bucket.truth, 'truth', 'either')
          for (const place of ['either', 'together', 'call']) add(0, bucket.dare[place], 'dare', place)
        }
        for (const [name, game] of Object.entries(games)) if (bucket[name]) add(game, bucket[name])
      }
    }
  }
  return { decks, sources }
}
function clean(value, deck) {
  check(typeof value === 'string', 'Enter text.')
  const text = value.trim().replace(/\s+/g, ' ')
  check(text && !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(text), 'Enter a valid prompt.')
  if (deck.custom) return text
  if (deck.group !== 'Standard')
    check(
      !/[{}]/.test(text.replaceAll('{count}', '').replaceAll('{others}', '')),
      'Use only {count} and {others} for player numbers.',
    )
  else check(!/[{}]/.test(text), 'Use Custom for names or Group packs for player counts.')
  return text
}
const display = (item) => (Array.isArray(item) ? item.join(' or ') + '?' : item)
const normal = (text) => text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
function validate(deck, value, index) {
  const pair = deck.game === 3
  let item
  if (pair) {
    check(Array.isArray(value) && value.length === 2, 'Enter two options.')
    item = value.map((v) => clean(v, deck))
    check(normal(item[0]) !== normal(item[1]), 'Use two different options.')
  } else item = clean(value, deck)
  if (deck.custom) {
    const error = templateError(display(item))
    check(!error, error)
  }
  const limit = deck.game >= 4 ? 140 : 200
  check(display(item).length <= limit, 'Keep the prompt within ' + limit + ' characters.')
  if (deck.game === 1)
    check(/^never have i ever .+/i.test(item), 'Start with “Never have I ever” and add a statement.')
  const variants = [normal(display(item))]
  if (pair) variants.push(normal(display([...item].reverse())))
  check(
    !deck.entries.some((x, i) => i !== index && variants.includes(normal(display(x)))),
    'That prompt is already in this pack.',
  )
  return item
}

export function change(root, request) {
  check(request && typeof request === 'object', 'Choose a question.')
  const { decks, sources } = catalog(root)
  const { id, revision, action, index, value } = request
  const deck = decks.find((d) => d.id === id)
  check(deck, 'Choose an existing pack.')
  check(revision === deck.revision, 'This pack changed. Reload the page and try again.')
  check(['add', 'edit', 'remove'].includes(action), 'Choose an action.')
  const { entries, minimum } = deck
  if (action !== 'add')
    check(Number.isInteger(index) && index >= 0 && index < entries.length, 'Choose a question.')
  if (action === 'remove') {
    check(
      entries.length > minimum,
      'Keep at least ' + minimum + ' prompts for this setting. Edit one or add a replacement first.',
    )
    entries.splice(index, 1)
  } else if (action === 'edit' && request.targetId && request.targetId !== deck.id) {
    // Both audiences live in the same file, so a move uses one atomic write.
    const target = decks.find((d) => d.id === request.targetId)
    check(
      deck.custom && target?.custom && deck.game === target.game,
      'Choose a Custom pack for this game.',
    )
    check(
      request.targetRevision === target.revision,
      'This pack changed. Reload the page and try again.',
    )
    target.entries.unshift(validate(target, value, -1))
    entries.splice(index, 1)
  } else if (action === 'edit') entries[index] = validate(deck, value, index)
  else entries.unshift(validate(deck, value, -1))

  const file = Number(deck.id.split('/')[0])
  const path = join(root, files[file])
  const temporary = path + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temporary, JSON.stringify(sources[file], null, 2) + '\n', { flag: 'wx' })
    renameSync(temporary, path)
  } finally {
    rmSync(temporary, { force: true })
  }
  return catalog(root).decks
}
