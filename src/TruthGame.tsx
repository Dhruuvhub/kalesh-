import { useState, type CSSProperties } from 'react'
import { Dices, RotateCcw, Check, ArrowRight, SkipForward } from 'lucide-react'
import { spinMs, type TurnView, type Lobby, type Action } from './shared'
const colors = ['#ff9479', '#83ded2', '#ffdb50', '#baa6ff', '#ffafcf', '#91cbff', '#ffb968']
const point = (r: number, deg: number) =>
  [200 + r * Math.sin((deg * Math.PI) / 180), 200 - r * Math.cos((deg * Math.PI) / 180)].join(' ')

function Wheel({ turn }: { turn: TurnView }) {
  const players = turn.players
  const step = 360 / players.length
  const start = point(182, -step / 2),
    end = point(182, step / 2)
  const selected = players.findIndex((p) => p.id === turn.selected)
  const [elapsed] = useState(() => Math.max(0, spinMs - (turn.stopsAt - turn.now)))
  const degrees = selected < 0 ? 0 : 360 * 6 - selected * step
  const rotation = {
    '--angle': degrees + 'deg',
    '--from':
      -Math.max(
        0,
        players.findIndex((p) => p.id === turn.previous),
      ) *
        step +
      'deg',
    animationDuration: spinMs + 'ms',
    animationDelay: -elapsed + 'ms',
  } as CSSProperties
  return (
    <div className="wheel" aria-hidden="true">
      <svg viewBox="0 0 400 400">
        <circle cx="200" cy="200" r="197" fill="#2c2340" stroke="#221b32" strokeWidth="4" />
        {Array.from({ length: 36 }, (_, i) => (
          <circle
            key={i}
            transform={'rotate(' + i * 10 + ' 200 200)'}
            cx="200"
            cy="10"
            r="3"
            fill={i % 2 ? '#fff9ea' : '#ffda4c'}
          />
        ))}
        <g className={turn.phase === 'spinning' ? 'rotor spinning' : 'rotor'} style={rotation}>
          {players.map((player, i) => {
            const label = Array.from(player.name)
            const length = Math.min(13, Math.floor(78 / players.length))
            const short = label.length > length ? label.slice(0, length - 1).join('') + '…' : player.name
            const size = Math.min(52, 450 / players.length)
            return (
              <g key={player.id} transform={'rotate(' + i * step + ' 200 200)'}>
                <path
                  d={'M200 200 L' + start + ' A182 182 0 0 1 ' + end + ' Z'}
                  stroke="#221b32"
                  strokeWidth="3"
                  fill={colors[i === 7 && players.length === 8 ? 4 : i % colors.length]}
                />
                <image
                  href={'/face-' + player.avatar + '.svg'}
                  x={200 - size / 2}
                  y={104 - size / 2}
                  width={size}
                  height={size}
                />
                <text
                  x="200"
                  y="60"
                  fontSize={players.length > 7 ? 16 : 19}
                  textAnchor="middle"
                  fill="#221b32"
                  fontWeight="1000"
                >
                  {short}
                </text>
              </g>
            )
          })}
        </g>
        <circle cx="200" cy="200" r="43" fill="#fff9ea" stroke="#221b32" strokeWidth="5" />
        <image href="/chilli.svg" x="163" y="171" width="75" height="60" />
      </svg>
      <svg className="pin" viewBox="0 0 50 60">
        <path
          d="M5 18 Q25 -12 45 18 L25 54Z"
          fill="#ff574f"
          stroke="#221b32"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <circle cx="25" cy="18" r="5" fill="white" />
      </svg>
    </div>
  )
}

export function TruthGame({
  room,
  send,
  disabled,
  confirmEnd,
}: {
  room: Lobby
  send: (action: Action, value?: unknown) => void
  disabled: boolean
  confirmEnd: () => void
}) {
  const t = room.turn!
  const settings = room.settings!
  const host = room.me === room.host
  const player = t.players.find((p) => p.id === t.selected)
  const mine = t.selected === room.me
  const online = room.players.filter((p) => p.online)
  const last = t.phase === 'done' && t.number === t.rounds
  const waiting = t.phase === 'ready' || t.phase === 'done'
  const enough = online.length >= 2
  const away = !online.some((p) => p.id === t.selected)
  return (
    <section className="game turn">
      <div className="split roundHead">
        <h2>Truth or Dare</h2>
        <span className="label">
          Turn {Math.max(1, t.number)} / {t.rounds}
        </span>
      </div>
      <div className="panel turnStage">
        <div className="wheelSide">
          {t.players.length >= 2 ? <Wheel key={t.id} turn={t} /> : <img src="/game-0.svg" alt="" />}
        </div>
        <div className="turnInfo">
          <span className="tag">
            {settings.genre} · {settings.level}
          </span>
          <p className="muted">{settings.place === 'call' ? 'On a call' : 'Sitting together'}</p>
          <div aria-live="polite">
            {t.phase === 'ready' ? (
              <>
                <h1>Who’s up first?</h1>
                <p>Spin to pick a player. Nobody repeats until everyone online has had a turn.</p>
              </>
            ) : t.phase === 'spinning' ? (
              <>
                <h1>Round it goes…</h1>
                <p>Watch the red pointer!</p>
              </>
            ) : t.phase === 'done' ? (
              <>
                <h1>{last ? 'That’s a wrap!' : t.skipped ? 'Turn passed!' : 'Nicely done!'}</h1>
                <p>
                  {t.completed} completed · {t.number - t.completed} passed
                </p>
              </>
            ) : (
              <>
                <div className="picked">
                  <img className="face" alt="" src={'/face-' + player?.avatar + '.svg'} />
                  {player?.name}
                </div>
                {t.phase === 'choose' ? (
                  <h1>{mine ? 'Truth or dare?' : 'Time to choose!'}</h1>
                ) : (
                  <>
                    <b className="label">{t.kind}</b>
                    <h2 className="turnPrompt">{t.prompt}</h2>
                  </>
                )}
                {away ? (
                  <p>Waiting for {player?.name} to reconnect…</p>
                ) : !mine ? (
                  <p>
                    {t.phase === 'choose'
                      ? 'Waiting for their pick…'
                      : 'It’s their turn. They can pass anytime.'}
                  </p>
                ) : null}
              </>
            )}
          </div>
          {waiting ? (
            <>
              {!enough && <p>Waiting for two connected players.</p>}
              {host ? (
                <button
                  className="primary big"
                  disabled={disabled || !enough}
                  onClick={() => send(last ? 'replay' : 'spin')}
                >
                  {last ? (
                    <>
                      <RotateCcw />
                      Play again
                    </>
                  ) : (
                    <>
                      <Dices />
                      {t.phase === 'ready' ? 'Spin the wheel' : 'Spin again'}
                    </>
                  )}
                </button>
              ) : (
                <p>Waiting for the host…</p>
              )}
            </>
          ) : mine && (t.phase === 'choose' || t.phase === 'prompt') ? (
            <div className="turnActions">
              {t.phase === 'choose' ? (
                <div className="row">
                  <button
                    className="mint big"
                    disabled={disabled}
                    onClick={() => send('choose', 'truth')}
                  >
                    Truth
                  </button>
                  <button
                    className="coral big"
                    disabled={disabled}
                    onClick={() => send('choose', 'dare')}
                  >
                    Dare
                  </button>
                </div>
              ) : (
                <button className="primary big" disabled={disabled} onClick={() => send('finish')}>
                  <Check />
                  Done
                </button>
              )}
              <button className="flat" disabled={disabled} onClick={() => send('pass')}>
                <SkipForward size={16} />
                Pass
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {host && (
        <button
          className="flat endgame"
          disabled={disabled}
          onClick={() => (last ? send('end') : confirmEnd())}
        >
          {last ? (
            <>
              <ArrowRight size={18} />
              Back to lobby
            </>
          ) : (
            'End game'
          )}
        </button>
      )}
    </section>
  )
}
