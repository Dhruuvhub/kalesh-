import { useEffect, useState } from 'react'
import { Check, Crown, Lock, Timer, ArrowRight, RotateCcw } from 'lucide-react'
import {
  games,
  cardGame,
  cardSeconds,
  never,
  truth,
  twoTruths,
  defaultGuessSeconds,
  guessOptions,
  guessLabel,
  rather,
  type Highlight,
  voteSeconds,
  type Lobby,
  type RoundView,
  type Action,
} from './shared'
import './rounds.css'
import { SettingsPanel } from './SettingsPanel'
import { ComfortControl } from './Advanced'
import { ChoiceReveal, Choices, modeLabel, privacyNotice } from './Choices'

type Controls = { room: Lobby; disabled: boolean; send: (action: Action, value?: unknown) => void }
export function Setup({ room, disabled, send }: Controls) {
  const min = games[room.game!].min
  const [rounds, setRounds] = useState(5)
  const online = room.players.filter((p) => p.online).length
  const host = room.me === room.host
  const guessSeconds = room.guessSeconds ?? defaultGuessSeconds
  return (
    <div className="setup">
      {room.game === twoTruths ? (
        <div className="panel pack packOptions">
          <div>
            <h3>Guessing time</h3>
            {host ? (
              <div role="group" aria-label="Guessing time">
                {guessOptions.map((seconds) => (
                  <button
                    key={seconds}
                    aria-pressed={guessSeconds === seconds}
                    disabled={disabled}
                    onClick={() => send('guessSeconds', seconds)}
                  >
                    {guessLabel(seconds)}
                  </button>
                ))}
              </div>
            ) : (
              <b>{guessLabel(guessSeconds)}</b>
            )}
          </div>
          <ol className="truthSteps">
            {games[twoTruths].rules.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      ) : (
        <SettingsPanel
          room={room}
          send={send}
          disabled={disabled}
          rounds={rounds}
          setRounds={setRounds}
        />
      )}
      <div className="muted">
        {online < min ? (
          <b>
            Invite {min - online} more {min - online === 1 ? 'friend' : 'friends'} to start.
          </b>
        ) : room.game === twoTruths ? (
          <b>Everyone writes at the same time.</b>
        ) : (
          <b>
            {room.game === truth
              ? !room.settings?.place && host
                ? 'Choose how you’re playing'
                : 'Everyone sees each turn'
              : cardGame(room.game)
                ? cardSeconds + 's to write'
                : voteSeconds + 's per round'}{' '}
            · Pass anytime
          </b>
        )}
      </div>
      {host ? (
        <button
          className="primary"
          disabled={
            disabled ||
            !!room.personal?.waiting ||
            online < min ||
            (room.game === truth && !room.settings?.place)
          }
          onClick={() => send('start', room.game === twoTruths ? undefined : rounds)}
        >
          Start game <ArrowRight size={18} />
        </button>
      ) : (
        <span>Waiting for the host</span>
      )}
    </div>
  )
}

function Voting({ round, room, disabled, send }: Controls & { round: RoundView }) {
  const [choice, setChoice] = useState('')
  const [left, setLeft] = useState(round.deadline - round.now)
  useEffect(() => {
    // Anchor to server time even when the player's system clock is wrong.
    const end = performance.now() + round.deadline - round.now
    const tick = () => setLeft(Math.max(0, end - performance.now()))
    tick()
    const timer = window.setInterval(tick, 150)
    return () => clearInterval(timer)
  }, [round.deadline, round.now])
  const frozen = disabled || left <= 0
  const pending = round.nominees.filter(
    (p) => p.id !== room.me && room.players.some((player) => player.id === p.id),
  )
  const selected = round.options
    ? choice === 'a' || choice === 'b'
    : pending.some((p) => p.id === choice)
  return (
    <>
      <div className="question">
        <div className="split">
          <span className="tag">
            {room.mode ? modeLabel(room.mode) : round.options ? 'Pick a side' : 'Private vote'}
          </span>
          <b role="timer" className={left <= 5000 ? 'clock urgent' : 'clock'}>
            <Timer size={20} />
            {Math.ceil(left / 1000)}s
          </b>
        </div>
        <h1>{room.game === rather ? 'Would you rather…' : round.prompt}</h1>
        <div className="timebar">
          <div style={{ width: Math.min(100, left / (voteSeconds * 10)) + '%' }} />
        </div>
      </div>
      <div className="ballot">
        {round.submitted || left <= 0 ? (
          <div className="waiting" role="status">
            <img src={'/game-' + room.game + '.svg'} alt="" />
            <h2>{left <= 0 ? 'Time’s up!' : 'Response locked!'}</h2>
            <p>{left <= 0 ? 'Counting responses…' : 'Waiting for the gang…'}</p>
          </div>
        ) : (
          <>
            {round.options ? (
              <>
                <p>{privacyNotice(room.mode)}</p>
                <Choices
                  options={round.options}
                  chosen={choice}
                  choose={setChoice}
                  disabled={frozen}
                />
              </>
            ) : (
              <>
                <p>
                  {room.mode === 'classic'
                    ? 'Pick one friend. Your name will appear under your pick.'
                    : 'Pick one friend. Only totals are revealed.'}
                </p>
                <div className="options">
                  {pending.map((p) => (
                    <button
                      key={p.id}
                      aria-pressed={choice === p.id}
                      disabled={frozen}
                      onClick={() => setChoice(p.id)}
                    >
                      <img alt="" className="face" src={'/face-' + p.avatar + '.svg'} />
                      <span>{p.name}</span>
                      {choice === p.id && <Check size={18} />}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="row">
              <button className="flat" disabled={frozen} onClick={() => send('vote', null)}>
                Pass
              </button>
              <button
                className="primary"
                disabled={frozen || !selected}
                onClick={() => send('vote', choice)}
              >
                <Lock size={17} /> {round.options ? 'Lock answer' : 'Lock vote'}
              </button>
            </div>
          </>
        )}
        <p className="progressText" role="status">
          {room.game === never && room.mode === 'anonymous'
            ? 'Anonymous · Totals only'
            : round.responses + ' of ' + round.nominees.length + ' responded'}
        </p>
      </div>
    </>
  )
}

function Reveal({ round }: { round: RoundView }) {
  const counts = round.counts!
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const sorted = [...round.nominees].sort((a, b) => counts[b.id] - counts[a.id])
  const leaders = sorted.filter((p) => total > 0 && counts[p.id] === counts[sorted[0].id])
  return (
    <div className="reveal">
      <p>{round.prompt}</p>
      <div className="champions">
        {leaders.map((p) => (
          <div key={p.id}>
            <Crown size={30} fill="#ffda4c" />
            <img alt="" className="face" src={'/face-' + p.avatar + '.svg'} />
          </div>
        ))}
      </div>
      <h1 role="status">
        {!total
          ? 'No votes this time'
          : leaders.length > 1
            ? 'It’s a tie!'
            : leaders[0].name + ' takes it!'}
      </h1>
      {leaders.length > 1 && <h2>{leaders.map((p) => p.name).join(' · ')}</h2>}
      {total > 0 ? (
        <div className="results">
          {sorted.map((p) => (
            <div key={p.id}>
              <div className="scoreRow">
                <strong>{p.name}</strong>
                <div className="bar">
                  <div
                    style={{
                      width: (100 * counts[p.id]) / total + '%',
                      background: leaders.includes(p) ? '#6845d9' : '#ff976d',
                    }}
                  />
                </div>
                <b>
                  {counts[p.id]} {counts[p.id] === 1 ? 'vote' : 'votes'}
                </b>
              </div>
              {round.groups && round.groups[p.id]?.length > 0 && (
                <div className="team voters" aria-label={'Voted for ' + p.name}>
                  {round.nominees
                    .filter((n) => round.groups![p.id].includes(n.id))
                    .map((n) => (
                      <span key={n.id}>
                        <img alt="" src={'/face-' + n.avatar + '.svg'} />
                        {n.name}
                      </span>
                    ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p>Everyone passed or ran out of time.</p>
      )}
    </div>
  )
}

function recapLine(h: Highlight) {
  if (!h.split) return h.winners.join(' · ') || 'No votes'
  const { options, counts } = h.split
  if (!counts[0] && !counts[1]) return 'No answers'
  return options.map((text, i) => text + ' · ' + counts[i]).join('  /  ')
}

export function Game({ room, disabled, send, confirmEnd }: Controls & { confirmEnd: () => void }) {
  const game = games[room.game!]
  const min = game.min
  const round = room.round!
  const host = room.me === room.host
  const enough = room.players.filter((p) => p.online).length >= min
  const eligible = round.nominees.some((n) => n.id === room.me)
  const last = round.number === round.rounds
  const recap = round.phase === 'recap'
  const reveal = round.phase === 'reveal'
  return (
    <section className="game" data-game={room.game}>
      <div className="split roundHead">
        <h2>{game.name}</h2>
        <small className="desktop">
          {room.settings?.advanced && 'Advanced · '}
          {room.settings?.genre} · {room.settings?.level}
        </small>
        <span className="label">
          {recap ? 'Game recap' : 'Round ' + round.number + ' / ' + round.rounds}
        </span>
      </div>
      <ComfortControl room={room} send={send} disabled={disabled} />
      <div className="panel stage" key={round.id}>
        {recap ? (
          <div className="summary">
            <img src={'/game-' + room.game + '.svg'} alt="" />
            <h1>That’s a wrap!</h1>
            {round.highlights?.map((h) => (
              <div key={h.number}>
                <p>
                  {h.number}.{' '}
                  {room.game === rather && h.split?.counts.some(Boolean)
                    ? 'Would you rather…'
                    : h.prompt}
                </p>
                <b>{recapLine(h)}</b>
              </div>
            ))}
          </div>
        ) : !eligible ? (
          <div className="waiting">
            <h2>Game in progress</h2>
            <p>You’ll join {last ? 'the next game' : 'next round'}.</p>
          </div>
        ) : round.phase === 'paused' ? (
          <div className="waiting" role="status">
            <h2>Waiting for a friend</h2>
            <p>The timer is paused until {min} players are connected.</p>
          </div>
        ) : reveal ? (
          round.options ? (
            <ChoiceReveal round={round} mode={room.mode} dilemma={room.game === rather} />
          ) : (
            <Reveal round={round} />
          )
        ) : (
          <Voting round={round} room={room} send={send} disabled={disabled} />
        )}
        {(reveal || recap) && (
          <div className="advance">
            {host ? (
              <>
                {!enough && (!last || recap) && <p>Waiting for {min} connected players.</p>}
                {recap ? (
                  <button
                    className="primary"
                    disabled={disabled || !enough}
                    onClick={() => send('replay')}
                  >
                    <RotateCcw size={18} />
                    Play again
                  </button>
                ) : (
                  <button
                    className="primary"
                    disabled={disabled || (!last && !enough)}
                    onClick={() => send('next')}
                  >
                    {last ? 'See recap' : 'Next round'} <ArrowRight size={19} />
                  </button>
                )}
              </>
            ) : (
              <p>Waiting for the host…</p>
            )}
          </div>
        )}
      </div>
      {host && (
        <button
          className="flat endgame"
          disabled={disabled}
          onClick={() => (recap ? send('end') : confirmEnd())}
        >
          {recap ? 'Back to lobby' : 'End game'}
        </button>
      )}
    </section>
  )
}
