import { useState, type CSSProperties } from 'react'
import { ComfortControl } from './Advanced'
import { Shuffle, RotateCcw, Check, ArrowRight, SkipForward, Send, Sparkles } from 'lucide-react'
import { spinMs, promptLimit, type TurnView, type Lobby, type Action } from './shared'

type SendAction = (action: Action, value?: unknown) => void

function Bottle({ turn }: { turn: TurnView }) {
  const { players, selected, asker } = turn
  const slots = players.length + (players.length % 2)
  const tip = players.findIndex((p) => p.id === selected)
  const base = (tip + slots / 2) % slots
  const swap = players.findIndex((p) => p.id === asker)
  const [elapsed] = useState(() => Math.max(0, spinMs - (turn.stopsAt - turn.now)))
  const rotation = {
    '--angle': (turn.angle ?? 0) + 1800 + 'deg',
    '--from': (turn.fromAngle ?? 0) + 'deg',
    animationDuration: spinMs + 'ms',
    animationDelay: -elapsed + 'ms',
  } as CSSProperties
  const reveal = turn.phase !== 'spinning' && turn.phase !== 'ready'
  return (
    <div className="bottleTable" aria-hidden="true">
      <svg viewBox="0 0 420 420">
        <circle cx="210" cy="210" r="206" fill="#fff9ea" stroke="#221b32" strokeWidth="4" />
        <circle
          cx="210"
          cy="210"
          r="128"
          fill="#f6ecdc"
          stroke="#d9c7aa"
          strokeWidth="2.5"
          strokeDasharray="4 8"
        />
        {players.map((player, i) => {
          // Swap the asker into the opposite seat, including the spare seat in odd groups.
          const seat = tip < 0 ? i : i === swap ? base : i === base ? swap : i
          const angle = (seat * 2 * Math.PI) / slots
          const role = player.id === selected ? 'player' : player.id === asker ? 'asker' : ''
          const name = Array.from(player.name)
          const size = slots > 8 ? 42 : 49
          const x = 210 + 164 * Math.sin(angle)
          const y = 210 - 164 * Math.cos(angle)
          return (
            <g key={player.id} transform={'translate(' + x + ' ' + y + ')'} data-role={role}>
              {role && reveal && (
                <circle
                  r="33"
                  fill={role === 'player' ? '#ffda4c' : '#b69bff'}
                  stroke="#221b32"
                  strokeWidth="2.5"
                />
              )}
              <image
                href={'/face-' + player.avatar + '.svg'}
                x={-size / 2}
                y={-size / 2 - 6}
                width={size}
                height={size}
              />
              <text
                y="29"
                fontSize="15"
                textAnchor="middle"
                fontWeight="1000"
                fill="#221b32"
                stroke="#fff9ea"
                strokeWidth="4"
                paintOrder="stroke"
              >
                {name.length > 7 ? name.slice(0, 6).join('') + '…' : player.name}
              </text>
            </g>
          )
        })}
        <g className={turn.phase === 'spinning' ? 'bottle spinning' : 'bottle'} style={rotation}>
          <g stroke="#221b32" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
            <path data-end="player" d="M210 84l-14 15h28z" fill="#ffda4c" />
            <path data-end="asker" d="M210 336l-14-15h28z" fill="#b69bff" />
            <path
              d="M196 117h28v44c0 18 25 18 25 44v87q0 18-17 18h-44q-17 0-17-18v-87c0-26 25-26 25-44z"
              fill="#78dbbf"
            />
            <path d="M240 202v85q0 12-12 12h-45" stroke="#3ab598" strokeWidth="8" fill="none" />
            <path d="M206 134v22m-6 22q-19 12-19 28v5" stroke="white" strokeWidth="7" fill="none" />
            <rect x="191" y="107" width="38" height="17" rx="5" fill="#ffda4c" />
            <rect x="171" y="218" width="78" height="60" rx="8" fill="#fff9ea" />
            <image href="/chilli.svg" x="178" y="222" width="64" height="52" />
            <path d="M181 292h58" strokeWidth="3" />
          </g>
        </g>
      </svg>
    </div>
  )
}

function AskerPanel({
  turn,
  send,
  disabled,
  advanced,
}: {
  turn: TurnView
  send: SendAction
  disabled: boolean
  advanced?: boolean
}) {
  const [draft, setDraft] = useState('')
  const [custom, setCustom] = useState(!turn.suggestion)
  const question = turn.kind === 'truth'
  const noun = question ? 'question' : 'dare'
  const preview = !custom && turn.suggestion
  return (
    <form
      className="askForm"
      onSubmit={(e) => {
        e.preventDefault()
        if (!disabled && (preview || draft.trim()))
          send('sendPrompt', preview ? undefined : draft.trim())
      }}
    >
      {preview ? (
        <blockquote aria-live="polite">{preview}</blockquote>
      ) : (
        <label>
          Your {noun}
          <textarea
            value={draft}
            maxLength={promptLimit}
            rows={3}
            placeholder={
              question ? 'What’s your biggest guilty pleasure?' : 'Do your best celebrity impression.'
            }
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
      )}
      <div className="askIdeas">
        <button
          type="button"
          className="flat"
          disabled={disabled}
          onClick={() => {
            setCustom(false)
            send('suggest')
          }}
        >
          <Sparkles size={16} />
          {preview ? 'Try another' : 'Suggest a ' + noun}
        </button>
        {preview && (
          <button type="button" className="flat" onClick={() => setCustom(true)}>
            Write my own
          </button>
        )}
      </div>
      <button className="primary" disabled={disabled || (!preview && !draft.trim())}>
        <Send size={17} />
        {advanced && !preview ? 'Send for approval' : 'Send ' + noun}
      </button>
      <p>
        {advanced && !preview
          ? 'Keep it respectful. The player reviews your text privately before sharing.'
          : 'Only you can see this until you send it.'}
      </p>
    </form>
  )
}

export function TruthGame({
  room,
  send,
  disabled,
  confirmEnd,
}: {
  room: Lobby
  send: SendAction
  disabled: boolean
  confirmEnd: () => void
}) {
  const t = room.turn!
  const settings = room.settings!
  const host = room.me === room.host
  const player = t.players.find((p) => p.id === t.selected)
  const asker = t.players.find((p) => p.id === t.asker)
  const mine = room.me === t.selected
  const asking = room.me === t.asker
  const online = room.players.filter((p) => p.online)
  const away = [asker, player].find((p) => p && !online.some((s) => s.id === p.id))
  const last = t.phase === 'done' && t.number === t.rounds
  const playing =
    t.phase === 'choose' || t.phase === 'ask' || t.phase === 'prompt' || t.phase === 'review'
  const actionName = t.kind === 'truth' ? 'question' : 'dare'
  return (
    <section className="game turn">
      <div className="split roundHead">
        <h2>Truth or Dare</h2>
        <span className="label">
          Turn {Math.max(1, t.number)} / {t.rounds}
        </span>
      </div>
      <div className="panel turnStage">
        <div className="bottleSide">
          <Bottle key={t.id} turn={t} />
          <div className="bottleKey">
            <span>Base · Asker</span>
            <span>Cap · Player</span>
          </div>
        </div>
        <div className="turnInfo">
          <div className="turnSettings">
            {settings.advanced && 'Advanced · '}
            {settings.genre} · {settings.level} ·{' '}
            {settings.place === 'call' ? 'On a call' : 'Sitting together'}
          </div>
          <div className="turnStatus" aria-live="polite">
            {t.phase === 'ready' && (
              <>
                <h1>Spin the bottle</h1>
                <p>The cap picks who chooses Truth or Dare. The base picks who asks.</p>
              </>
            )}
            {t.phase === 'spinning' && <h1>Who’s it gonna be?</h1>}
            {t.phase === 'done' && (
              <>
                <h1>{last ? 'That’s a wrap!' : t.skipped ? 'Turn passed!' : 'Nicely done!'}</h1>
                <p>
                  {t.completed} completed · {t.number - t.completed} passed
                </p>
                {!last && online.length >= 2 && <p>Spinning again…</p>}
              </>
            )}
            {playing && (
              <>
                <div className="pair">
                  <div>
                    <span>Asker</span>
                    <strong>{asker?.name}</strong>
                  </div>
                  <ArrowRight size={20} />
                  <div>
                    <span>Player</span>
                    <strong>{player?.name}</strong>
                  </div>
                </div>
                {away && <p>Waiting for {away.name} to reconnect…</p>}
                {t.phase === 'choose' &&
                  (mine ? <h1>Truth or dare?</h1> : <p>{player?.name} is choosing Truth or Dare.</p>)}
                {t.phase === 'ask' && (
                  <>
                    <h2>
                      {player?.name} picked {t.kind === 'truth' ? 'Truth' : 'Dare'}!
                    </h2>
                    <p>
                      {asking
                        ? t.kind === 'truth'
                          ? 'Ask ' + player?.name + ' a question.'
                          : 'Give ' + player?.name + ' a dare.'
                        : asker?.name + ' is preparing a ' + actionName + '.'}
                    </p>
                  </>
                )}
                {t.phase === 'review' &&
                  (mine ? (
                    <>
                      <b className="label">Private preview</b>
                      <h2 className="turnPrompt">{t.prompt}</h2>
                      <p>Only you can share this custom {actionName} with the group.</p>
                    </>
                  ) : (
                    <p>
                      {player?.name} is reviewing the {actionName} privately.
                    </p>
                  ))}
                {t.phase === 'prompt' && (
                  <>
                    <b className="label">{t.kind}</b>
                    <h2 className="turnPrompt">{t.prompt}</h2>
                    <p>
                      {mine
                        ? t.kind === 'truth'
                          ? 'Answer out loud, then tap Done.'
                          : 'Do the dare, then tap Done.'
                        : player?.name + (t.kind === 'truth' ? ' is answering.' : ' is doing the dare.')}
                    </p>
                  </>
                )}
              </>
            )}
          </div>
          {(t.phase === 'ready' || t.phase === 'done') && online.length < 2 && (
            <p>Waiting for two connected players.</p>
          )}
          {(t.phase === 'ready' || last) &&
            (host ? (
              <button
                className="primary big"
                disabled={disabled || online.length < 2}
                onClick={() => send(last ? 'replay' : 'spin')}
              >
                {last ? (
                  <>
                    <RotateCcw /> Play again
                  </>
                ) : (
                  <>
                    <Shuffle /> Spin the bottle
                  </>
                )}
              </button>
            ) : (
              <p>Waiting for the host…</p>
            ))}
          {asking && t.phase === 'ask' && (
            <AskerPanel
              key={t.id}
              turn={t}
              send={send}
              disabled={disabled || !!away}
              advanced={settings.advanced}
            />
          )}
          {mine && playing && (
            <div className="turnActions">
              {t.phase === 'review' && (
                <div className="row">
                  <button className="primary" disabled={disabled} onClick={() => send('approvePrompt')}>
                    Share with group
                  </button>
                  <button disabled={disabled} onClick={() => send('rejectPrompt')}>
                    Ask for another
                  </button>
                </div>
              )}
              {t.phase === 'choose' && (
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
              )}
              {t.phase === 'prompt' && (
                <button className="primary big" disabled={disabled} onClick={() => send('finish')}>
                  <Check /> Done
                </button>
              )}
              <button className="flat" disabled={disabled} onClick={() => send('pass')}>
                <SkipForward size={16} />
                Pass
              </button>
            </div>
          )}
        </div>
      </div>
      <ComfortControl room={room} send={send} disabled={disabled} />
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
