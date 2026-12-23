import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, ArrowRight, Check, LockKeyhole, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { games, genres, levels } from '../src/shared'
import { Modal } from '../src/Modal'
import '@fontsource/lilita-one/latin.css'
import '@fontsource-variable/nunito'
import '../src/style.css'
import './style.css'

type Entry = string | [string, string]
type Deck = {
  id: string
  revision: string
  game: number
  group: string
  genre: string
  level: string
  kind: string
  place: string
  minimum: number
  entries: Entry[]
}
type Dialog = { action: 'add' | 'edit' | 'remove'; deck: Deck; index?: number }
const names: Record<string, string> = {
  together: 'Together',
  call: 'On a call',
  either: 'Anywhere',
  truth: 'Truth',
  dare: 'Dare',
  Duo: 'Duo · 2',
  Trio: 'Trio · 3',
  Crew: 'Crew · 4–6',
  Party: 'Party · 7–12',
}
const text = (item: Entry) => (typeof item === 'string' ? item : item.join(' or ') + '?')
const describe = (d: Deck) =>
  [d.group === 'Standard' ? '' : d.group, d.genre, d.level, d.kind, d.place]
    .filter(Boolean)
    .map((v) => names[v] || v)
    .join(' · ')
const message = (e: unknown) => (e instanceof Error ? e.message : 'Reconnect to the dashboard.')
if (location.hash) {
  sessionStorage.setItem('key', location.hash.slice(1))
  history.replaceState(null, '', '/')
}
async function request(body?: unknown): Promise<Deck[]> {
  const res = await fetch('/api/questions', {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + (sessionStorage.getItem('key') ?? ''),
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await res.json()
  if (!res.ok) throw new Error(result.error)
  return result
}
function Pick({
  label,
  value,
  values,
  change,
  all,
}: {
  label: string
  value: string
  values: readonly string[]
  change: (v: string) => void
  all?: string
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
      {all && <option value="">{all}</option>}
      {values.map((v) => (
        <option key={v} value={v}>
          {names[v] || v}
        </option>
      ))}
    </select>
  )
}
function Editor({
  dialog,
  decks,
  close,
  saved,
}: {
  dialog: Dialog
  decks: Deck[]
  close: () => void
  saved: (data: Deck[], target: Deck, action: Dialog['action']) => void
}) {
  const { index, action } = dialog
  const [deck, setDeck] = useState(dialog.deck)
  const current = index === undefined ? undefined : deck.entries[index]
  const pair = deck.game === 3
  const [a, setA] = useState(
    Array.isArray(current) ? current[0] : (current ?? (deck.game === 1 ? 'Never have I ever ' : '')),
  )
  const [b, setB] = useState(Array.isArray(current) ? current[1] : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const draft = deck.group !== 'Standard'
  const locked = action === 'remove' && deck.entries.length <= deck.minimum
  const limit = deck.game >= 4 ? 140 : 200
  const length = pair ? text([a, b]).length : a.length
  const others = decks.filter((d) => d.game === deck.game)
  const change = (key: 'genre' | 'level' | 'kind' | 'place' | 'group', value: string) => {
    const next = { ...deck, [key]: value }
    const matches = others.filter(
      (d) =>
        d.group === next.group &&
        d.genre === next.genre &&
        d.level === next.level &&
        d.kind === next.kind,
    )
    setDeck(matches.find((d) => d.place === next.place) ?? matches[0])
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || locked) return
    setBusy(true)
    try {
      const data = await request({
        action,
        id: deck.id,
        revision: deck.revision,
        index,
        value: pair ? [a, b] : a,
      })
      saved(data, deck, action)
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }
  const title =
    action === 'remove' ? 'Remove question?' : action === 'edit' ? 'Edit question' : 'Add question'
  return (
    <Modal
      title={title}
      close={() => {
        if (!busy) close()
      }}
    >
      <form className="editor" onSubmit={submit}>
        <strong>
          {games[deck.game].name} · {draft ? 'Advanced' : 'Standard'}
        </strong>
        {action === 'add' ? (
          <div className="fields">
            {draft && (
              <Pick
                label="Player group"
                value={deck.group}
                values={['Duo', 'Trio', 'Crew', 'Party']}
                change={(v) => change('group', v)}
              />
            )}
            <Pick label="Genre" values={genres} value={deck.genre} change={(v) => change('genre', v)} />
            <Pick label="Level" values={levels} value={deck.level} change={(v) => change('level', v)} />
            {deck.kind && (
              <Pick
                label="Type"
                values={['truth', 'dare']}
                value={deck.kind}
                change={(v) => change('kind', v)}
              />
            )}
            {deck.place && (
              <Pick
                label="Setting"
                values={[...new Set(others.filter((d) => d.kind === deck.kind).map((d) => d.place))]}
                value={deck.place}
                change={(v) => change('place', v)}
              />
            )}
          </div>
        ) : (
          <span className="muted">{describe(deck)}</span>
        )}
        {action === 'remove' ? (
          <>
            <blockquote>{text(current!)}</blockquote>
            {locked ? (
              <span role="alert">
                This pack needs {deck.minimum} prompts. Edit this one or add a replacement first.
              </span>
            ) : (
              <span>This will remove it from the local pack.</span>
            )}
          </>
        ) : (
          <>
            <label>
              {pair
                ? 'Option A'
                : deck.game >= 4
                  ? 'Writing suggestion'
                  : deck.game === 1
                    ? 'Statement'
                    : deck.kind === 'dare'
                      ? 'Dare'
                      : 'Question'}
              <textarea
                autoFocus
                required
                rows={pair ? 2 : 4}
                value={a}
                onChange={(e) => setA(e.target.value)}
                maxLength={limit}
              />
            </label>
            {pair && (
              <label>
                Option B
                <textarea
                  required
                  rows={2}
                  value={b}
                  onChange={(e) => setB(e.target.value)}
                  maxLength={limit}
                />
              </label>
            )}
            <small>
              {length} / {limit} characters
            </small>
            {draft && (
              <span className="muted">
                Use {'{count}'} for all players and {'{others}'} for everyone else. These packs are used
                in Advanced Mode.
              </span>
            )}
          </>
        )}
        {error && <div role="alert">{error}</div>}
        <div className="row">
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            className={action === 'remove' ? 'coral' : 'primary'}
            disabled={
              busy ||
              locked ||
              (action !== 'remove' && (length > limit || !a.trim() || (pair && !b.trim())))
            }
          >
            {action === 'remove' ? 'Remove' : action === 'edit' ? 'Save changes' : 'Add question'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
const empty = { genre: '', level: '', kind: '', place: '', group: '', search: '' }
const size = 12
function Library() {
  const [data, setData] = useState<Deck[]>([])
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(false)
  const [game, setGame] = useState(0)
  const [filter, setFilter] = useState(empty)
  const [page, setPage] = useState(0)
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState<Dialog>()
  useEffect(() => {
    request()
      .then(setData)
      .catch((e) => setError(message(e)))
  }, [])
  if (!data.length)
    return (
      <main className="center">
        <h2>Kalesh · Question library</h2>
        <p>{error || 'Opening your packs…'}</p>
      </main>
    )
  const decks = data.filter((d) => (d.group !== 'Standard') === draft)
  const byGame = decks.filter((d) => d.game === game)
  const matches = byGame.filter(
    (d) =>
      (!filter.group || d.group === filter.group) &&
      (!filter.level || d.level === filter.level) &&
      (!filter.genre || d.genre === filter.genre) &&
      (!filter.kind || d.kind === filter.kind) &&
      (!filter.place || d.place === filter.place),
  )
  const rows = matches
    .flatMap((deck) => deck.entries.map((entry, index) => ({ deck, entry, index })))
    .filter(({ entry }) => text(entry).toLowerCase().includes(filter.search.toLowerCase().trim()))
  const count = (items: Deck[]) => items.reduce((n, d) => n + d.entries.length, 0)
  const pages = Math.ceil(rows.length / size)
  const start = page * size
  const update = (next: Partial<typeof empty>) => {
    setFilter({ ...filter, ...next })
    setPage(0)
    setNotice('')
  }
  const choose = (g: number) => {
    setGame(g)
    update(empty)
  }
  function saved(next: Deck[], target: Deck, action: Dialog['action']) {
    setDialog(undefined)
    setData(next)
    if (action !== 'remove') {
      const { level, genre, kind, place, group } = target
      update({ ...empty, genre, level, kind, place, group: draft ? group : '' })
      setPage(Math.floor((dialog?.index ?? 0) / size))
    } else if (rows.length === start + 1 && page > 0) setPage(page - 1)
    setNotice(
      action === 'remove'
        ? 'Removed from local pack'
        : action === 'edit'
          ? 'Changes saved locally'
          : 'Added to local pack',
    )
  }
  const filtered = Object.values(filter).some(Boolean)
  const gameIds = [...new Set(decks.map((d) => d.game))].sort((a, b) => a - b)
  return (
    <>
      <header>
        <div className="wrap split">
          <div className="brand">
            <img src="/chilli.svg" alt="" />
            Kalesh
          </div>
          <span className="private">
            <LockKeyhole size={16} /> Local only
          </span>
        </div>
      </header>
      <main className="wrap library">
        <div className="topline">
          <div>
            <h1>Question library</h1>
            <p className="muted">
              {draft
                ? 'Group-size packs for Advanced Mode. Pair-specific prompts are managed separately.'
                : 'Changes go live on your next deployment.'}
            </p>
          </div>
          <div className="tabs">
            {['Standard', 'Group packs'].map((label, i) => (
              <button
                key={label}
                aria-pressed={draft === !!i}
                onClick={() => {
                  setDraft(!!i)
                  choose(0)
                }}
              >
                {label} <span>{count(data.filter((d) => (d.group !== 'Standard') === !!i))}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="workspace">
          <nav aria-label="Question packs">
            {gameIds.map((g) => (
              <button key={g} className="gamePick" aria-pressed={game === g} onClick={() => choose(g)}>
                <img src={'/game-' + g + '.svg'} alt="" />
                {games[g].name}
                <small>{count(decks.filter((d) => d.game === g))}</small>
              </button>
            ))}
          </nav>
          <section className="panel collection">
            <div className="topline">
              <h2>{games[game].name}</h2>
              <button
                className="primary"
                onClick={() => setDialog({ action: 'add', deck: matches[0] ?? byGame[0] })}
              >
                <Plus size={19} />
                Add question
              </button>
            </div>
            {game >= 4 && (
              <p className="muted">Writing suggestions only. Player submissions stay private.</p>
            )}
            <div className="tools">
              <div className="search">
                <Search size={18} />
                <input
                  type="search"
                  aria-label="Search questions"
                  placeholder="Search questions"
                  value={filter.search}
                  onChange={(e) => update({ search: e.target.value })}
                />
              </div>
              {draft && (
                <Pick
                  all="All groups"
                  label="Player group"
                  values={['Duo', 'Trio', 'Crew', 'Party']}
                  value={filter.group}
                  change={(group) => update({ group })}
                />
              )}
              <Pick
                all="All genres"
                label="Genre"
                values={genres}
                value={filter.genre}
                change={(genre) => update({ genre })}
              />
              <Pick
                all="All levels"
                label="Level"
                values={levels}
                value={filter.level}
                change={(level) => update({ level })}
              />
              {game === 0 && (
                <>
                  <Pick
                    all="All types"
                    label="Type"
                    values={['truth', 'dare']}
                    value={filter.kind}
                    change={(kind) => update({ kind, place: '' })}
                  />
                  <Pick
                    all="All settings"
                    label="Setting"
                    values={[
                      ...new Set(
                        byGame.filter((d) => !filter.kind || d.kind === filter.kind).map((d) => d.place),
                      ),
                    ]}
                    value={filter.place}
                    change={(place) => update({ place })}
                  />
                </>
              )}
            </div>
            <div className="results">
              <span>
                {rows.length
                  ? start + 1 + '–' + Math.min(start + size, rows.length) + ' of ' + rows.length
                  : '0 results'}
              </span>
              {filtered && (
                <button className="flat" onClick={() => update(empty)}>
                  Clear filters
                </button>
              )}
              {notice && (
                <span role="status">
                  <Check size={16} />
                  {notice}
                </span>
              )}
              <div className="pager">
                <button aria-label="Previous page" disabled={!page} onClick={() => setPage(page - 1)}>
                  <ArrowLeft size={18} />
                </button>
                <button
                  aria-label="Next page"
                  disabled={page + 1 >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  <ArrowRight size={18} />
                </button>
              </div>
            </div>
            {!rows.length && (
              <p className="empty">No questions here yet. Change your filters or add one.</p>
            )}
            {rows.slice(start, start + size).map(({ deck, entry, index }) => (
              <article key={deck.id + index}>
                <div>
                  <small>{describe(deck)}</small>
                  <p>{text(entry)}</p>
                </div>
                <button
                  title="Edit"
                  aria-label="Edit question"
                  className="flat"
                  onClick={() => setDialog({ action: 'edit', deck, index })}
                >
                  <Pencil size={17} />
                </button>
                <button
                  title="Remove"
                  aria-label="Remove question"
                  className="flat remove"
                  onClick={() => setDialog({ action: 'remove', deck, index })}
                >
                  <Trash2 size={18} />
                </button>
              </article>
            ))}
          </section>
        </div>
      </main>
      {dialog && (
        <Editor dialog={dialog} decks={decks} close={() => setDialog(undefined)} saved={saved} />
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<Library />)
