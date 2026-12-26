import { useEffect, useRef, useState, type FormEvent } from 'react'
import { renderNames, templateLength, templateError } from '../src/prompt-template'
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
  custom: boolean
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
const audiences = ['Singles', 'Couples']
const sections = ['Standard', 'Group packs', 'Custom'] as const
const sectionOf = (d: Deck) =>
  d.custom ? 'Custom' : d.group === 'Standard' ? 'Standard' : 'Group packs'
const describe = (d: Deck) =>
  [d.group === 'Standard' ? '' : d.group, d.genre, d.level, d.kind, d.place]
    .filter(Boolean)
    .map((v) => names[v] || v)
    .join(' · ')
const message = (e: unknown) => (e instanceof Error ? e.message : 'Reconnect to the dashboard.')
const storageKey = 'kalesh-admin-session'
async function unlock() {
  const code = location.hash.slice(1)
  if (!code) return
  history.replaceState(null, '', location.pathname)
  const res = await fetch('/api/unlock', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + code },
  })
  const result = await res.json()
  if (res.ok) localStorage.setItem(storageKey, result.key)
  else if (!localStorage.getItem(storageKey)) throw new Error(result.error)
}
async function request(body?: unknown): Promise<Deck[]> {
  const res = await fetch('/api/questions', {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + (localStorage.getItem(storageKey) ?? ''),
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
  const current = index === undefined ? undefined : dialog.deck.entries[index]
  const pair = deck.game === 3
  const [a, setA] = useState(
    Array.isArray(current) ? current[0] : (current ?? (deck.game === 1 ? 'Never have I ever ' : '')),
  )
  const [b, setB] = useState(Array.isArray(current) ? current[1] : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const draft = sectionOf(deck) === 'Group packs'
  const lastField = useRef<HTMLTextAreaElement | null>(null)
  const first = useRef<HTMLTextAreaElement>(null)
  const insertName = (token: string) => {
    const field = lastField.current ?? first.current
    if (!field) return
    field.setRangeText(token, field.selectionStart, field.selectionEnd, 'end')
    if (field === first.current) setA(field.value)
    else setB(field.value)
    field.focus()
  }
  const locked = action === 'remove' && deck.entries.length <= deck.minimum
  const limit = deck.game >= 4 ? 140 : 200
  const prompt = pair ? text([a, b]) : a
  const length = deck.custom ? templateLength(prompt) : prompt.length
  const issue = deck.custom && action !== 'remove' ? templateError(prompt) : ''
  const moving = action === 'edit' && dialog.deck.id !== deck.id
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
    if (busy || locked || issue) return
    setBusy(true)
    try {
      const data = await request({
        action,
        id: moving ? dialog.deck.id : deck.id,
        revision: moving ? dialog.deck.revision : deck.revision,
        ...(moving && { targetId: deck.id, targetRevision: deck.revision }),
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
          {games[deck.game].name} · {sectionOf(deck)}
        </strong>
        {action === 'add' || (deck.custom && action === 'edit') ? (
          <>
            {deck.custom && (
              <div className="audiences" role="group" aria-label="Audience">
                {audiences.map((group) => (
                  <button
                    key={group}
                    type="button"
                    aria-pressed={deck.group === group}
                    onClick={() => change('group', group)}
                  >
                    {deck.group === group && <Check size={16} />}
                    {group}
                  </button>
                ))}
              </div>
            )}
            <div className="fields">
              {draft && (
                <Pick
                  label="Player group"
                  value={deck.group}
                  values={['Duo', 'Trio', 'Crew', 'Party']}
                  change={(v) => change('group', v)}
                />
              )}
              {!deck.custom && (
                <Pick
                  label="Genre"
                  values={genres}
                  value={deck.genre}
                  change={(v) => change('genre', v)}
                />
              )}
              <Pick
                label="Level"
                values={levels}
                value={deck.level}
                change={(v) => change('level', v)}
              />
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
          </>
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
            {deck.custom && (
              <div className="insertNames">
                <div>
                  <span>Insert name</span>
                  {['{player}', '{match}'].map((token) => (
                    <button key={token} type="button" onClick={() => insertName(token)}>
                      <Plus size={14} />
                      {token}
                    </button>
                  ))}
                </div>
                <p>
                  {deck.game === 0
                    ? '{player} takes the turn. {match} is the asker.'
                    : 'Everyone sees the same pair in this vote.'}{' '}
                  {deck.group === 'Couples'
                    ? 'Only confirmed partners appear together.'
                    : 'Kalesh pairs two compatible singles.'}
                </p>
              </div>
            )}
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
                ref={first}
                onFocus={(e) => {
                  lastField.current = e.currentTarget
                }}
                autoFocus
                required
                rows={pair || deck.custom ? 2 : 4}
                value={a}
                onChange={(e) => setA(e.target.value)}
                maxLength={limit}
              />
            </label>
            {pair && (
              <label>
                Option B
                <textarea
                  onFocus={(e) => {
                    lastField.current = e.currentTarget
                  }}
                  required
                  rows={2}
                  value={b}
                  onChange={(e) => setB(e.target.value)}
                  maxLength={limit}
                />
              </label>
            )}
            <small>
              {length} / {limit} characters{deck.custom && ' with full names'}
            </small>
            {issue ? (
              <div role="alert">{issue}</div>
            ) : (
              deck.custom && (
                <div className="sample" aria-live="polite">
                  <b>Preview · Asha & Kabir</b>
                  <p>
                    {renderNames(
                      pair ? text([a || '…', b || '…']) : a || 'Your question will appear here.',
                      'Asha',
                      'Kabir',
                    )}
                  </p>
                </div>
              )
            )}
            {draft && (
              <span className="muted">
                Use {'{count}'} for all players and {'{others}'} for everyone else. These packs are used
                in Advanced Mode.
              </span>
            )}
          </>
        )}
        {error && !issue && <div role="alert">{error}</div>}
        <div className="row">
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            className={action === 'remove' ? 'coral' : 'primary'}
            disabled={
              busy ||
              locked ||
              !!issue ||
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
  const [section, setSection] = useState<(typeof sections)[number]>(
    location.pathname === '/custom' ? 'Custom' : 'Standard',
  )
  const draft = section === 'Group packs'
  const custom = section === 'Custom'
  const [game, setGame] = useState(0)
  const [filter, setFilter] = useState(empty)
  const [page, setPage] = useState(0)
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState<Dialog>()
  useEffect(() => {
    unlock()
      .then(() => request())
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
  const decks = data.filter((d) => sectionOf(d) === section)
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
      update({
        ...empty,
        genre: custom ? '' : genre,
        level,
        kind,
        place,
        group: draft || custom ? group : '',
      })
      setPage(target.id === dialog?.deck.id ? Math.floor((dialog.index ?? 0) / size) : 0)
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
              {custom
                ? 'Name a pair in Advanced → Spicy → Custom. Changes go live after deployment.'
                : draft
                  ? 'Group-size packs for Advanced Mode. Use Custom for player names.'
                  : 'Changes go live on your next deployment.'}
            </p>
          </div>
          <div className="tabs">
            {sections.map((label) => (
              <button
                key={label}
                aria-pressed={section === label}
                onClick={() => {
                  setSection(label)
                  choose(0)
                }}
              >
                {label} <span>{count(data.filter((d) => sectionOf(d) === label))}</span>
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
              {custom ? (
                <Pick
                  all="All audiences"
                  label="Audience"
                  values={audiences}
                  value={filter.group}
                  change={(group) => update({ group })}
                />
              ) : (
                <Pick
                  all="All genres"
                  label="Genre"
                  values={genres}
                  value={filter.genre}
                  change={(genre) => update({ genre })}
                />
              )}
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
