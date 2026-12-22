import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, BookOpen, Check, Trophy, MousePointerSquareDashed, RotateCcw } from 'lucide-react'
import {
  claimWord,
  gridSizes,
  defaultGridSize,
  scoreRemoved,
  type GridState,
  type Lobby,
  type Action,
} from './shared'
import { Disagree, GridReviews } from './GridReviews'
import { Modal } from './Modal'
import './word-grid.css'

export const gridColors = [
  '#6742cb',
  '#bf334c',
  '#097354',
  '#155eba',
  '#aa4c00',
  '#a52e89',
  '#0a7082',
  '#6a7010',
  '#803a25',
  '#345281',
  '#833bb0',
  '#1e6430',
]
type Controls = { room: Lobby; disabled: boolean; send: (action: Action, value?: unknown) => void }

function Order({
  players,
  me,
  current,
}: {
  players: { id: string; name: string; color: number; score?: number }[]
  me: string
  current?: string
}) {
  return (
    <ol className="gridOrder" aria-label="Turn order">
      {players.map((p) => (
        <li
          key={p.id}
          style={{ color: gridColors[p.color] }}
          aria-current={current === p.id ? 'step' : undefined}
        >
          <span>
            {p.name}
            {me === p.id ? ' (you)' : ''}
          </span>
          {p.score !== undefined && <b>{p.score}</b>}
        </li>
      ))}
    </ol>
  )
}

export function GridSetup({ room, disabled, send }: Controls) {
  const host = room.me === room.host
  const players = room.players.filter((p) => p.online).map((p, color) => ({ ...p, color }))
  const size = room.gridSize ?? defaultGridSize
  return (
    <div className="setup">
      <div className="panel gridSettings">
        <h2>Board size</h2>
        <div className="gridSizes">
          {gridSizes.map((n) => (
            <button
              key={n}
              aria-pressed={size === n}
              disabled={!host || disabled}
              onClick={() => send('gridSize', n)}
            >
              {n} × {n}
              <small>{n * n} turns</small>
            </button>
          ))}
        </div>
        <h2>Turn order</h2>
        <p className="muted">A random player starts, then play follows this order.</p>
        <Order players={players} me={room.me} />
      </div>
      <span className="muted">
        {players.length < 2
          ? 'Invite one more friend to start.'
          : 'One letter per turn · Highest score wins'}
      </span>
      {host ? (
        <button
          className="primary"
          disabled={disabled || players.length < 2}
          onClick={() => send('start')}
        >
          Start game <ArrowRight size={18} />
        </button>
      ) : (
        <span>Waiting for the host</span>
      )}
    </div>
  )
}

const squareName = (i: number, size: number) =>
  String.fromCharCode(65 + (i % size)) + (Math.floor(i / size) + 1)

export function WordGrid({
  grid,
  room,
  disabled,
  send,
  confirmEnd,
}: Controls & { grid: GridState; confirmEnd: () => void }) {
  const [index, setIndex] = useState<number | null>(null)
  const [letter, setLetter] = useState('')
  const [history, setHistory] = useState(false)
  const [selection, setSelection] = useState<number[]>([])
  const [placed, setPlaced] = useState<number>()
  const [later, setLater] = useState<string[]>([])
  const actionPanel = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const { cells, players, current, size, last, words, moves } = grid
  const host = room.me === room.host
  const player = players[current]
  const me = players.findIndex((p) => p.id === room.me)
  const controls = { grid, me, disabled, send }
  const offer = grid.claims?.find((c) => c.by === me)
  const selecting = !!offer && selection.includes(offer.index)
  const startSelection = () => {
    if (offer) setSelection([offer.index])
    setPlaced(undefined)
  }
  const appealable = words.filter(
    (w) => w.by === me && w.decision === 'removed' && !grid.reviews?.some((r) => r.word === w.word),
  )
  const appeal = [...appealable].reverse().find((w) => !later.includes(w.word))
  function requestAppeal(word: string) {
    send('appealWord', { word })
    setHistory(false)
  }
  const proposal = selecting ? claimWord(grid, offer, selection) : undefined
  const unavailable =
    proposal &&
    (words.some((w) => w.word === proposal.word) || grid.reviews?.some((r) => r.word === proposal.word))
  const voting = !!grid.reviews?.length
  const needsVote = grid.reviews?.find(
    (r) => r.voters.includes(me) && !r.yes.includes(me) && !r.no.includes(me),
  )
  const highlight = needsVote ?? grid.reviews?.[0]
  const prompt = offer && placed === offer.index && !selecting && !needsVote && !history
  const mine = player?.id === room.me
  const present = players.filter((p) => room.players.some((s) => p.id === s.id))
  const online = present.filter((p) => room.players.some((s) => p.id === s.id && s.online))
  const watching = !present.some((p) => p.id === room.me)
  const waiting = online.length < 2 || !online.includes(player)
  const done = current === -1
  const winners = grid.winners?.map((i) => players[i]) ?? []
  const previous = last && cells[last.index]
  const points = last?.scored.reduce((sum, w) => sum + w.length, 0) ?? 0
  const activeColor = gridColors[player?.color]
  useEffect(() => {
    if (index !== null) input.current?.focus()
  }, [index])
  useEffect(() => {
    setIndex(null)
  }, [moves, current])
  useEffect(() => {
    if (appeal || selecting || needsVote) actionPanel.current?.scrollIntoView({ block: 'nearest' })
  }, [appeal?.word, selecting, needsVote?.id])
  useEffect(() => {
    const viewport = scroll.current
    if (viewport && last && viewport.scrollWidth > viewport.clientWidth) {
      const tile = viewport
        .querySelector(selecting || highlight ? '.marked' : '.latest')
        ?.getBoundingClientRect()
      const bounds = viewport.getBoundingClientRect()
      if (tile && (tile.left < bounds.left || tile.right > bounds.right))
        viewport.scrollLeft += tile.left - bounds.left - (bounds.width - tile.width) / 2
    }
  }, [moves, current, last?.index, selecting, highlight?.id])
  const canPlay = mine && !waiting && !disabled && !selecting
  return (
    <section className="wordMatch">
      <div className="split gridTitle">
        <h2>Word Grid</h2>
        <span className="muted">
          {moves} / {cells.length}
        </span>
        <button className="flat" onClick={() => setHistory(true)}>
          <BookOpen size={17} /> Words ({words.filter((w) => !scoreRemoved(w)).length})
        </button>
      </div>
      <div className="panel gridFrame">
        <div className="gridBanner">
          <div className="gridTurn" role="status">
            {done && voting ? (
              'Board full · Voting in progress'
            ) : done ? (
              <>
                <Trophy size={21} /> {winners.map((w) => w.name).join(', ')}{' '}
                {winners.length === 1 ? 'wins' : 'tie'} with {winners[0].score}!
              </>
            ) : waiting ? (
              'Waiting for players to reconnect…'
            ) : (
              <>
                <strong style={{ color: activeColor }}>{player.name}</strong>
                {mine ? ' · Your turn' : '’s turn'}
                {watching ? ' · Watching' : ''}
              </>
            )}
          </div>
          <Order players={present} me={room.me} current={player?.id} />
          <p className="gridUpdate" aria-live="polite">
            {last && previous ? (
              <>
                <b style={{ color: gridColors[players[previous.by].color] }}>
                  {players[previous.by].name}
                </b>{' '}
                placed {previous.letter} at {squareName(last.index, size)}
                {last.scored.map((word, i) => (
                  <Fragment key={word}>
                    {i ? ' + ' : ' · '}
                    {word}
                    <Disagree {...controls} word={word} />
                  </Fragment>
                ))}
                {last.repeats.length > 0 && ' · ' + last.repeats.join(', ') + ' already scored'}
                <b> · +{points}</b>
              </>
            ) : (
              'Pick any empty square. Build words across or down.'
            )}
          </p>
          {grid.verdict && (
            <p role="status" className="gridVerdict">
              {grid.verdict}
            </p>
          )}
        </div>
        <div ref={actionPanel} className="gridReviewPanel">
          {voting && <GridReviews {...controls} serverTime={room.reviewTime!} />}
          {appeal && !selecting && (
            <div className="gridClaim appealOffer" role="status">
              <div>
                <strong>
                  {appeal.word} lost {appeal.word.length} points
                </strong>
                <p>Ask the others to restore them.</p>
              </div>
              <div className="row">
                <button
                  className="primary"
                  disabled={disabled}
                  onClick={() => requestAppeal(appeal.word)}
                >
                  <RotateCcw size={16} /> Appeal {appeal.word}
                </button>
                <button
                  className="flat"
                  onClick={() => setLater((current) => [...current, appeal.word])}
                >
                  Later
                </button>
              </div>
            </div>
          )}
          {offer &&
            !prompt &&
            (selecting ? (
              <div className="gridClaim picking">
                <p aria-live="polite">
                  {proposal ? (
                    <strong>
                      {proposal.word} · +{proposal.word.length}
                    </strong>
                  ) : (
                    'Tap the outlined tiles across or down from ' + squareName(offer.index, size) + '.'
                  )}
                </p>
                {unavailable && <p>Already scored or under review.</p>}
                <div className="row">
                  <button
                    className="primary"
                    disabled={!proposal || disabled || !!unavailable}
                    onClick={() => send('claimWord', { index: offer.index, tiles: selection })}
                  >
                    Ask for approval
                  </button>
                  <button className="flat" onClick={() => setSelection([])}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="gridClaim">
                <strong>Missed a word at {squareName(offer.index, size)}?</strong>
                <div className="row">
                  <button className="primary" onClick={startSelection}>
                    <MousePointerSquareDashed size={16} />
                    Select tiles
                  </button>
                </div>
              </div>
            ))}
        </div>
        <p className={'gridPan s' + size}>Swipe sideways to see all {size} columns</p>
        <div className="gridScroll" ref={scroll}>
          <div
            className="letterBoard"
            style={{ '--side': size, '--turn': activeColor } as CSSProperties}
            role="group"
            aria-label={size + ' by ' + size + ' word board'}
          >
            {cells.map((cell, i) => {
              const owner = cell && players[cell.by]
              const selectable = selecting && offer.lines.some((line) => line.includes(i))
              const marked = selecting ? selection.includes(i) : highlight?.tiles.includes(i)
              const label =
                squareName(i, size) +
                (owner && cell ? ', ' + cell.letter + ' by ' + owner.name : ', empty')
              return (
                <button
                  key={i}
                  className={
                    'letterTile' +
                    (cell ? ' filled' : '') +
                    (last?.index === i ? ' latest' : '') +
                    (marked ? ' marked' : '') +
                    (selectable ? ' selectable' : '')
                  }
                  title={label}
                  aria-label={label}
                  style={owner ? { color: gridColors[owner.color] } : undefined}
                  aria-pressed={selectable ? marked : undefined}
                  disabled={selecting ? !selectable || i === offer.index : !!cell || !canPlay}
                  onClick={() => {
                    if (selecting) {
                      setSelection((current) =>
                        current.includes(i) ? current.filter((n) => n !== i) : [...current, i],
                      )
                      return
                    }
                    setLetter('')
                    setIndex(i)
                  }}
                >
                  {cell?.letter}
                </button>
              )
            })}
          </div>
        </div>
      </div>
      {host && (
        <div className="gridActions">
          {done && (
            <button
              className="primary"
              disabled={disabled || voting || room.players.filter((s) => s.online).length < 2}
              onClick={() => send('replay')}
            >
              Play again
            </button>
          )}
          <button
            className="flat"
            disabled={disabled || (done && voting)}
            onClick={() => (done ? send('end') : confirmEnd())}
          >
            {done ? 'Back to lobby' : 'End game'}
          </button>
        </div>
      )}
      {prompt && (
        <Modal title="Did we miss a word?" close={() => setPlaced(undefined)}>
          <div className="claimPrompt">
            <img src="/game-8.svg" alt="" width="86" />
            <p>
              Your <b>{cells[offer.index]?.letter}</b> at <b>{squareName(offer.index, size)}</b> is
              already selected. Tap the other letters in your word, then ask the group to approve it.
            </p>
            <div className="row">
              <button className="primary" onClick={startSelection}>
                <MousePointerSquareDashed size={18} />
                Select tiles
              </button>
              <button className="flat" onClick={() => setPlaced(undefined)}>
                Not now
              </button>
            </div>
          </div>
        </Modal>
      )}
      {index !== null && mine && (
        <Modal title={'Place at ' + squareName(index, size)} close={() => setIndex(null)}>
          <form
            className="letterForm"
            onSubmit={(e) => {
              e.preventDefault()
              if (!canPlay || !letter) return
              setPlaced(index)
              send('place', { index, letter, move: moves })
              setIndex(null)
            }}
          >
            <label htmlFor="gridLetter">Enter one letter from A to Z</label>
            <input
              id="gridLetter"
              ref={input}
              style={{ color: activeColor }}
              autoComplete="off"
              autoCapitalize="characters"
              enterKeyHint="done"
              value={letter}
              onChange={(e) => {
                const v = e.target.value
                if (/^[a-zA-Z]?$/.test(v)) setLetter(v.toUpperCase())
              }}
              onFocus={(e) => e.target.select()}
              required
            />
            <p className="muted">Your letter is final once placed.</p>
            <button className="primary" type="submit" disabled={!letter || !canPlay}>
              <Check size={18} /> Place letter
            </button>
          </form>
        </Modal>
      )}
      {history && (
        <Modal title="Words found" close={() => setHistory(false)}>
          {!words.length && <p>No words yet. Try a two-letter word like AT.</p>}
          {[...words].reverse().map((entry) => {
            const { word, by, decision } = entry
            return (
              <div className="gridWord" key={word}>
                <b>{scoreRemoved(entry) ? <s>{word}</s> : word}</b>
                <span style={{ color: gridColors[players[by].color] }}>{players[by].name}</span>
                {appealable.includes(entry) ? (
                  <button
                    className="primary historyAppeal"
                    disabled={disabled}
                    aria-label={'Appeal ' + word}
                    onClick={() => requestAppeal(word)}
                  >
                    Appeal
                  </button>
                ) : (
                  <strong>
                    {decision === 'denied'
                      ? 'Appeal lost'
                      : scoreRemoved(entry)
                        ? 'Removed'
                        : '+' + word.length}
                  </strong>
                )}
                <Disagree {...controls} word={word} onVote={() => setHistory(false)} />
              </div>
            )
          })}
          <button onClick={() => setHistory(false)}>Back to game</button>
        </Modal>
      )}
    </section>
  )
}
