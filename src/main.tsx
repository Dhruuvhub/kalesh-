import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleHelp,
  Copy,
  Crown,
  Ellipsis,
  Lock,
  LogOut,
  Plus,
  Shuffle,
  Ticket,
  Unlock,
  Users,
} from 'lucide-react'
import {
  capacity,
  codePattern,
  games,
  playable,
  cardGame,
  cardSeconds,
  liveGame,
  wordGrid,
  twoTruths,
  guessLabel,
  voteSeconds,
  type Lobby,
  type Action,
} from './shared'
import { Game, Setup } from './Game'
import { AnonymousGame } from './AnonymousGame'
import { Modal } from './Modal'
import { GridSetup, WordGrid, gridColors } from './WordGrid'
import { TruthGame } from './TruthGame'
import { TwoTruths } from './TwoTruths'
import '@fontsource/lilita-one'
import '@fontsource-variable/nunito'
import './style.css'

const api = (code: string) => '/api/rooms/' + code
const faceNames = [
  'Coral grin',
  'Mint frown',
  'Sunny laugh',
  'Purple poker face',
  'Pink grin',
  'Orange frown',
  'Blue laugh',
]
const Face = ({ i }: { i: number }) => <img alt="" className="face" src={'/face-' + i + '.svg'} />
const Picture = ({ i }: { i: number }) => <img alt="" className="picture" src={'/game-' + i + '.svg'} />
const msg = (err: unknown) =>
  err instanceof Error ? err.message : 'Something went wrong. Please try again.'

async function post(path: string, data: unknown) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(10000),
  })
  const result = await res.json().catch(() => null)
  if (!res.ok || !result)
    throw new Error(result?.error || 'The room server is unavailable. Please retry.')
  return result
}

function Header({ children }: { children?: ReactNode }) {
  const [help, setHelp] = useState(false)
  const logo = (
    <>
      <img src="/chilli.svg" alt="" />
      Kalesh
    </>
  )
  return (
    <header>
      <div className="wrap split">
        {children ? (
          <div className="brand">{logo}</div>
        ) : (
          <a className="brand" href="/">
            {logo}
          </a>
        )}
        {children || (
          <button className="flat" onClick={() => setHelp(true)}>
            <CircleHelp size={19} />
            How it works
          </button>
        )}
        {help && (
          <Modal title="Get the gang together" close={() => setHelp(false)}>
            <ol>
              <li>Create a room with a nickname and a face.</li>
              <li>Send friends your link or six-character code. Everyone joins on their own device.</li>
              <li>Tap a game to read the rules. Once the host picks a game, mark yourself ready.</li>
            </ol>
            <p className="muted">
              Most Likely To, Anonymous Confessions and The Hot Seat need three players. The other
              games start with two.
            </p>
            <button className="primary" onClick={() => setHelp(false)}>
              Got it
            </button>
          </Modal>
        )}
      </div>
    </header>
  )
}

function Home() {
  return (
    <>
      <Header />
      <main className="wrap hero">
        <div className="copy">
          <h1>
            A little
            <br />
            <span>kalesh?</span>
          </h1>
          <p>Eight party games. One private room.</p>
          <div className="row">
            <a className="button primary big" href="/create">
              <Plus />
              Create a room
            </a>
            <a className="button big" href="/join">
              <Ticket />
              Join a room
            </a>
          </div>
          <div className="hint">
            <Users size={18} /> 2–12 friends <span>·</span> No sign-up
          </div>
        </div>
        <div className="deck" aria-hidden="true">
          {[1, 3, 0].map((i) => (
            <div className="playingCard" key={i}>
              <Picture i={i} />
            </div>
          ))}
        </div>
      </main>
    </>
  )
}

function Identity({
  join = false,
  initial = '',
  notice = '',
}: {
  join?: boolean
  initial?: string
  notice?: string
}) {
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState(0)
  const [code, setCode] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(notice)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (join && !codePattern.test(code))
      return setError('Enter the six-character code from your invite.')
    if (!name.trim()) return setError('Enter a nickname.')
    setBusy(true)
    setError('')
    try {
      const res = await post(join ? api(code) + '/join' : '/api/rooms', { name, avatar })
      location.replace('/r/' + res.code)
    } catch (err) {
      setError(msg(err))
      setBusy(false)
    }
  }
  return (
    <>
      <Header />
      <main className="wrap center">
        <form className="panel form" onSubmit={submit}>
          <a className="back" href="/">
            <ArrowLeft size={18} /> Home
          </a>
          <h1>{join ? 'Join the gang' : 'Who’s hosting?'}</h1>
          {join && (
            <label>
              Room code
              <input
                autoFocus={!initial}
                autoComplete="off"
                spellCheck="false"
                placeholder="6 characters"
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.trim().toUpperCase().replace(/\s/g, '').slice(0, 6))
                }
              />
            </label>
          )}
          <label>
            Nickname
            <input
              autoFocus={!join || !!initial}
              maxLength={16}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="What should we call you?"
              autoComplete="nickname"
            />
          </label>
          <fieldset>
            <legend>Pick your face</legend>
            <div className="avatars">
              {faceNames.map((label, i) => (
                <button
                  type="button"
                  key={i}
                  aria-label={label}
                  aria-pressed={i === avatar}
                  onClick={() => setAvatar(i)}
                >
                  <Face i={i} />
                </button>
              ))}
            </div>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="primary big">
            {busy ? 'One second…' : join ? 'Join room' : 'Create room'} <ArrowUpRight />
          </button>
        </form>
      </main>
    </>
  )
}

function Invite({ room }: { room: Lobby }) {
  const [info, setInfo] = useState('')
  const link = location.origin + '/r/' + room.code
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
  async function copy(value: string, type: string) {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(value)
      else {
        const el = document.createElement('textarea')
        el.value = value
        document.querySelector('dialog')!.append(el)
        el.select()
        const ok = document.execCommand('copy')
        el.remove()
        if (!ok) throw Error()
      }
      setInfo(type + ' copied!')
    } catch {
      setInfo('Select the text to copy it manually.')
    }
  }
  return (
    <>
      {room.locked && (
        <p className="warning">The host must unlock the room before new friends can join.</p>
      )}
      {!local && <QRCodeSVG value={link} size={164} title="Scan to join the room" marginSize={3} />}
      <button className="code yellow" aria-label="Copy code" onClick={() => copy(room.code, 'Code')}>
        {room.code} <Copy size={18} />
      </button>
      <div className="linkrow">
        <input aria-label="Room link" value={link} readOnly onFocus={(e) => e.currentTarget.select()} />
        <button className="primary" onClick={() => copy(link, 'Link')}>
          Copy link
        </button>
      </div>
      {local && (
        <p className="muted">
          This local link works on this computer. Use another browser profile to join as a friend.
        </p>
      )}
      <p role="status">{info}</p>
    </>
  )
}

function Board({
  room,
  connected,
  send,
  error,
  busy,
}: {
  room: Lobby
  connected: boolean
  send: (a: Action, v?: unknown) => void
  error: string
  busy: boolean
}) {
  const [modal, setModal] = useState<'invite' | 'leave' | 'manage' | 'game' | 'end' | null>(null)
  const grid = room.grid
  const active = room.turn ?? room.round ?? room.cards ?? room.truths ?? grid
  const scores = new Map(grid?.players.map((p) => [p.id, p]))
  const roster = grid
    ? [...room.players].sort((a, b) => (scores.get(b.id)?.score ?? -1) - (scores.get(a.id)?.score ?? -1))
    : room.players
  useEffect(() => {
    if (active?.id) {
      setModal(null)
      setExpanded(false)
      window.scrollTo(0, 0)
    }
  }, [active?.id])
  useEffect(() => {
    if (room.round?.phase === 'reveal' || room.round?.phase === 'recap') window.scrollTo(0, 0)
  }, [room.round?.phase])
  const [target, setTarget] = useState('')
  const [preview, setPreview] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const host = room.me === room.host
  const you = room.players.find((s) => s.id === room.me)!
  const owner = room.players.find((s) => s.id === room.host)!
  const friend = room.players.find((s) => s.id === target)
  const online = room.players.filter((s) => s.online).length
  const ready = room.players.filter((s) => s.online && s.ready).length
  const disabled = !connected || busy
  const close = () => setModal(null)
  const run = (a: Action, v?: unknown) => {
    close()
    send(a, v)
  }
  function inspect(i: number) {
    if (i === 7) {
      const eligible = games
        .map((_, n) => n)
        .filter((n) => liveGame(n) && games[n].min <= Math.max(2, online))
      i = eligible[Math.floor(Math.random() * eligible.length)]
    }
    setPreview(i)
    setModal('game')
  }
  const game = games[preview]
  const selected = room.game
  const inSetup = liveGame(selected)
  useEffect(() => {
    setModal((current) => (current === 'game' ? null : current))
    window.scrollTo(0, 0)
  }, [selected])
  return (
    <>
      <Header>
        <div className="row">
          {active && selected !== null && (
            <button className="flat liveRules" onClick={() => inspect(selected)}>
              <CircleHelp size={17} /> Rules
            </button>
          )}
          <span className="label desktop">Room</span>
          <b className="code">{room.code}</b>
          <button className="yellow" onClick={() => setModal('invite')}>
            Invite <Plus size={19} />
          </button>
        </div>
      </Header>
      <main className="wrap lobby">
        {!connected && (
          <p className="warning" role="status">
            Reconnecting… Your spot is reserved for a minute.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {room.interrupted && (
          <p className="warning" role="status">
            The game ended because too few players remained in the round. Start again when you have
            enough players.
          </p>
        )}
        <div className="board">
          <aside className="panel roster">
            <div className="split rosterHead">
              <h2>{grid ? 'Scores' : 'The gang'}</h2>
              <span className="count" aria-live="polite">
                {room.players.length} / {capacity}
              </span>
              <button
                className="flat mobile"
                aria-expanded={expanded}
                aria-label="Toggle players"
                onClick={() => setExpanded(!expanded)}
              >
                <ChevronDown />
              </button>
            </div>
            <div className={expanded ? 'members' : 'members collapsed'}>
              {roster.map((s) => (
                <div key={s.id} className="person">
                  {scores.has(s.id) ? (
                    <strong className="gridScore" style={{ color: gridColors[scores.get(s.id)!.color] }}>
                      {scores.get(s.id)!.score}
                    </strong>
                  ) : (
                    <Face i={s.avatar} />
                  )}
                  <div className="personText">
                    <b>
                      {s.name}
                      {s.id === room.me ? ' (you)' : ''}
                    </b>
                    <small>
                      {!s.online
                        ? 'Reconnecting'
                        : grid
                          ? !scores.has(s.id)
                            ? 'Watching'
                            : grid.players[grid.current]?.id === s.id
                              ? 'Playing now'
                              : grid.current === -1
                                ? 'Final score'
                                : 'In game'
                          : room.turn
                            ? room.turn.phase === 'spinning' || room.turn.phase === 'done'
                              ? 'In game'
                              : room.turn.selected === s.id
                                ? 'Player'
                                : room.turn.asker === s.id
                                  ? 'Asker'
                                  : 'In game'
                            : room.cards
                              ? room.cards.chair?.id === s.id
                                ? 'In the hot seat'
                                : 'In game'
                              : room.round
                                ? room.round.nominees.some((p) => p.id === s.id)
                                  ? 'Playing'
                                  : 'Waiting'
                                : room.truths
                                  ? room.truths.players.includes(s.id)
                                    ? 'In game'
                                    : 'Watching'
                                  : s.ready
                                    ? 'Ready'
                                    : 'In lobby'}
                    </small>
                  </div>
                  {room.host === s.id && (
                    <span className="badge">
                      <Crown size={14} /> Host
                    </span>
                  )}
                  {host && s.id !== room.me && (
                    <button
                      className="flat manage"
                      aria-label={'Manage ' + s.name}
                      disabled={disabled}
                      onClick={() => {
                        setTarget(s.id)
                        setModal('manage')
                      }}
                    >
                      <Ellipsis />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="rosterFoot">
              {!active && inSetup && (
                <button
                  disabled={disabled}
                  className={you.ready ? 'mint' : host ? 'readyHost' : 'primary'}
                  aria-pressed={you.ready}
                  onClick={() => send('ready', !you.ready)}
                >
                  {you.ready ? (
                    <>
                      <Check size={19} /> Ready · Undo
                    </>
                  ) : (
                    'I’m ready'
                  )}
                </button>
              )}
              <div className="split">
                {host ? (
                  <button
                    className="flat"
                    disabled={disabled}
                    title={room.locked ? 'Unlock' : 'Lock room'}
                    onClick={() => send(room.locked ? 'unlock' : 'lock')}
                  >
                    {room.locked ? (
                      <>
                        <Unlock size={16} />
                        Unlock
                      </>
                    ) : (
                      <>
                        <Lock size={16} />
                        Lock room
                      </>
                    )}
                  </button>
                ) : (
                  <span>{room.locked ? 'Locked' : online + ' online'}</span>
                )}
                <button className="flat" title="Leave" onClick={() => setModal('leave')}>
                  <LogOut size={16} /> Leave
                </button>
              </div>
            </div>
          </aside>
          {grid ? (
            <WordGrid
              key={grid.id}
              room={room}
              grid={grid}
              disabled={disabled}
              send={send}
              confirmEnd={() => setModal('end')}
            />
          ) : room.truths ? (
            <TwoTruths
              key={room.truths.id}
              room={room}
              disabled={disabled}
              send={send}
              confirmEnd={() => setModal('end')}
            />
          ) : room.cards ? (
            <AnonymousGame
              key={room.cards.id}
              room={room}
              disabled={disabled}
              send={send}
              confirmEnd={() => setModal('end')}
            />
          ) : room.turn ? (
            <TruthGame room={room} send={send} disabled={disabled} confirmEnd={() => setModal('end')} />
          ) : room.round ? (
            <Game room={room} send={send} disabled={disabled} confirmEnd={() => setModal('end')} />
          ) : (
            <section>
              {inSetup && selected !== null ? (
                <>
                  <div className="chosen">
                    <div className="split setupLinks">
                      {host ? (
                        <button
                          className="flat"
                          disabled={disabled}
                          onClick={() => send('select', null)}
                        >
                          <ArrowLeft size={18} /> Change game
                        </button>
                      ) : (
                        <span className="muted">{owner.name} is hosting</span>
                      )}
                      <button className="flat" onClick={() => inspect(selected)}>
                        <CircleHelp size={17} /> Rules
                      </button>
                    </div>
                    <div className="gameTitle">
                      <Picture i={selected} />
                      <div>
                        <h1>{games[selected].name}</h1>
                        <p className="muted" role="status">
                          {ready} of {online} ready
                        </p>
                      </div>
                    </div>
                  </div>
                  {selected === wordGrid ? (
                    <GridSetup room={room} send={send} disabled={disabled} />
                  ) : (
                    <Setup key={selected} room={room} send={send} disabled={disabled} />
                  )}
                </>
              ) : (
                <>
                  <div className="intro split">
                    <div>
                      <h1>{host ? 'Pick a game' : 'Game room'}</h1>
                      <p className="muted">
                        {!host && owner.name + ' is choosing. '}Tap a game for rules.
                      </p>
                    </div>
                    {host && (
                      <button className="tile shuffle" onClick={() => inspect(7)}>
                        <Shuffle size={18} /> Surprise me
                      </button>
                    )}
                  </div>
                  <div className="tiles">
                    {games.map(
                      (g, i) =>
                        liveGame(i) && (
                          <button
                            key={i}
                            className="tile gameCard"
                            onClick={() => inspect(i)}
                            style={{ background: 'color-mix(in srgb, ' + g.color + ' 62%, white)' }}
                          >
                            <Picture i={i} />
                            <span className="title">{g.name}</span>
                            <span className="minimum">{g.min}+ players</span>
                          </button>
                        ),
                    )}
                  </div>
                  {!host && (
                    <div className="extras">
                      <button className="tile flat" onClick={() => inspect(7)}>
                        <Shuffle size={16} /> Surprise me
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      </main>
      {modal === 'end' && (
        <Modal title="End this game?" close={close}>
          <p>Everyone will return to the lobby. The current game and results will be cleared.</p>
          <div className="row">
            <button onClick={close}>Keep playing</button>
            <button className="coral" disabled={disabled} onClick={() => run('end')}>
              Return to lobby
            </button>
          </div>
        </Modal>
      )}
      {modal === 'invite' && (
        <Modal title="Invite friends" close={close}>
          <Invite room={room} />
        </Modal>
      )}
      {modal === 'leave' && (
        <Modal title="Leave this room?" close={close}>
          <p>
            {room.players.length === 1
              ? 'You’re the last one here. Leaving closes this room.'
              : host
                ? 'Another player will take over as host.'
                : 'Your friends can keep the room open.'}
          </p>
          <div className="row">
            <button onClick={close}>Stay</button>
            <button className="primary" disabled={busy} onClick={() => run('leave')}>
              Leave room
            </button>
          </div>
        </Modal>
      )}
      {modal === 'manage' && (
        <Modal title={friend?.name || 'Player left'} close={close}>
          {friend && host && (
            <>
              <p>Choose what to do with this player.</p>
              <div className="row">
                <button disabled={disabled || !friend.online} onClick={() => run('transfer', target)}>
                  Make host
                </button>
                <button disabled={disabled} className="coral" onClick={() => run('remove', target)}>
                  Remove
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
      {modal === 'game' && 'rules' in game && (
        <Modal title={game.name} close={close}>
          <div className="rulesHeader" style={{ background: game.color }}>
            <Picture i={preview} />
            <div>
              <strong>How to play</strong>
              <div>
                {game.min}–{capacity} players
                {cardGame(preview) && ` · ${cardSeconds}s to write`}
                {preview === twoTruths && ' · 2 min to write'}
                {preview === twoTruths && room.guessSeconds && ' · ' + guessLabel(room.guessSeconds) + ' to guess'}
                {playable(preview) && ` · ${voteSeconds}s to vote`}
              </div>
            </div>
          </div>
          <ol className="rules">
            {game.rules.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {playable(preview) && (
            <p className="muted">Anonymous shows totals only. Named shows who picked what.</p>
          )}
          {preview === wordGrid && (
            <p className="muted">
              Tap Appeal beside your points to select another word across or down through your letter.
              Tap × to dispute a score. You can appeal a removed word once. A majority of the other
              players decides.
            </p>
          )}
          {!active && online < game.min && (
            <p className="muted">Waiting for {game.min - online} more.</p>
          )}
          {host && room.game !== preview ? (
            <button className="primary" disabled={disabled} onClick={() => run('select', preview)}>
              Pick for the room
            </button>
          ) : (
            <button onClick={close}>{active ? 'Back to game' : 'Back to lobby'}</button>
          )}
        </Modal>
      )}
    </>
  )
}

function Live({ code }: { code: string }) {
  const [room, setRoom] = useState<Lobby>()
  const [connected, setConnected] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [notice, setNotice] = useState<string>()
  const [replaced, setReplaced] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const leaving = useRef(false)
  useEffect(() => {
    let stopped = false,
      attempt = 0,
      timer: number,
      pulse: number
    let socket: WebSocket | undefined
    function retry() {
      if (stopped || leaving.current) return
      setConnected(false)
      setRetrying(true)
      timer = window.setTimeout(connect, Math.min(8000, 500 * 2 ** attempt++))
    }
    async function connect() {
      try {
        const res = await fetch(api(code) + '/session', {
          cache: 'no-store',
          signal: AbortSignal.timeout(8000),
        })
        if (stopped) return
        if (res.status === 401 || res.status === 404) {
          setNotice(res.status === 401 ? '' : 'This room is closed or the code is incorrect.')
          return
        }
        if (!res.ok) return retry()
        const ws = (socket = new WebSocket(
          (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + api(code) + '/socket',
        ))
        let last = Date.now()
        pulse = window.setInterval(() => {
          if (Date.now() - last > 45000) ws.close()
          else if (ws.readyState === 1) ws.send('ping')
        }, 20000)
        ws.onmessage = (event) => {
          last = Date.now()
          if (event.data === 'pong' || stopped) return
          attempt = 0
          setConnected(true)
          setRetrying(false)
          setRoom(JSON.parse(event.data))
        }
        ws.onclose = (event) => {
          clearInterval(pulse)
          if (stopped || leaving.current) return
          setConnected(false)
          if (event.code === 4001) setReplaced(true)
          else if (event.code === 4002 || event.code === 4003)
            setNotice(
              event.code === 4003 ? 'Your seat was removed by the host.' : 'This room has closed.',
            )
          else retry()
        }
      } catch {
        retry()
      }
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) location.reload()
    }
    window.addEventListener('pageshow', restore)
    connect()
    return () => {
      stopped = true
      clearTimeout(timer)
      clearInterval(pulse)
      socket?.close()
      window.removeEventListener('pageshow', restore)
    }
  }, [code])
  async function send(action: Action, value?: unknown) {
    setError('')
    setBusy(true)
    leaving.current = action === 'leave'
    try {
      await post(api(code) + '/action', {
        action,
        value,
        roundId: room?.round?.id ?? room?.turn?.id ?? room?.cards?.id ?? room?.grid?.id ?? room?.truths?.id,
      })
      if (leaving.current) location.replace('/')
    } catch (err) {
      if (leaving.current) location.reload()
      else setError(msg(err))
    } finally {
      setBusy(false)
    }
  }
  if (replaced)
    return (
      <>
        <Header />
        <main className="center">
          <h2>Room open in another tab</h2>
          <button onClick={() => location.reload()}>Use this tab</button>
        </main>
      </>
    )
  if (notice !== undefined) return <Identity initial={code} join notice={notice} />
  if (!room)
    return (
      <>
        <Header />
        <main className="center">
          <h2>{retrying ? 'Reconnecting…' : 'Opening room…'}</h2>
          <a href="/">Back home</a>
        </main>
      </>
    )
  return <Board room={room} send={send} connected={connected} error={error} busy={busy} />
}
function App() {
  const path = location.pathname.replace(/\/$/, '')
  if (path === '/create') return <Identity />
  if (path === '/join') return <Identity join />
  if (path.startsWith('/r/')) {
    const code = path.slice(3).toUpperCase()
    return codePattern.test(code) ? (
      <Live code={code} />
    ) : (
      <Identity join notice="Check the room code on your invite." />
    )
  }
  return <Home />
}
createRoot(document.getElementById('root')!).render(<App />)
