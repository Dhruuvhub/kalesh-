import { useEffect, useState } from 'react'
import { ArrowRight, Check, Lock, RotateCcw, Timer, Trophy, X } from 'lucide-react'
import { games, statementLimit, twoTruths, type Action, type Lobby } from './shared'
import './two-truths.css'

const labels = ['Truth 1', 'Truth 2', 'Lie']
const examples = [
  'I once missed a flight by one minute.',
  'I can juggle three oranges.',
  'I’ve met my favourite singer twice.',
]

function Write({ disabled, submit }: { disabled: boolean; submit: (lines: string[]) => void }) {
  const [lines, setLines] = useState(['', '', ''])
  const filled = lines.map((line) => line.trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean)
  const duplicate = new Set(filled).size < filled.length
  const ready = filled.length === 3 && !duplicate && !disabled
  return (
    <form
      className="truthForm"
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) submit(lines)
      }}
    >
      {labels.map((label, i) => (
        <div key={label}>
          <div className="split">
            <label htmlFor={'line' + i} className={i === 2 ? 'falseLabel' : ''}>
              {i === 2 ? <X size={16} /> : <Check size={16} />} {label}
            </label>
            <small className="muted">
              {lines[i].length}/{statementLimit}
            </small>
          </div>
          <textarea
            id={'line' + i}
            rows={2}
            placeholder={examples[i]}
            maxLength={statementLimit}
            autoComplete="off"
            required
            value={lines[i]}
            onChange={(e) => setLines(lines.map((line, j) => (i === j ? e.target.value : line)))}
          />
        </div>
      ))}
      {duplicate && <p role="alert">Use three different statements.</p>}
      <button className="primary" disabled={!ready}>
        <Lock size={17} /> Lock statements
      </button>
    </form>
  )
}

type Controls = {
  room: Lobby
  disabled: boolean
  send: (action: Action, value?: unknown) => void
  confirmEnd: () => void
}

export function TwoTruths({ room, disabled, send, confirmEnd }: Controls) {
  const game = room.truths!
  const { phase, deadline, now, players, number, total, author, submitted } = game
  const [choice, setChoice] = useState<number>()
  const [seconds, setSeconds] = useState(Math.ceil((deadline - now) / 1000))
  useEffect(() => {
    if (!deadline) return
    const end = performance.now() + deadline - now
    const tick = () => setSeconds(Math.max(0, Math.ceil((end - performance.now()) / 1000)))
    tick()
    const timer = window.setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [deadline, now])
  const host = room.host === room.me
  const watching = !players.includes(room.me)
  const mine = author === room.me
  const person = room.players.find((p) => p.id === author)
  const writing = phase === 'write'
  const reveal = phase === 'reveal'
  const done = phase === 'done'
  const canGuess = phase === 'guess' && !watching && !mine && !submitted
  const selected = game.guess ?? choice
  const markedLie = reveal ? game.lie : selected
  const locked = disabled || seconds <= 0
  const last = number === total
  const title = writing
    ? 'Can you fool your friends?'
    : done
      ? total
        ? 'Final scores'
        : 'Time’s up!'
      : reveal
        ? person?.name + '’s reveal'
        : mine
          ? 'Your turn to fool them'
          : person?.name + '’s statements'
  const hint = writing
    ? 'Write about yourself. We’ll shuffle the three statements.'
    : reveal
      ? mine || watching
        ? 'The answers are in.'
        : game.guess === undefined
          ? 'You didn’t guess in time.'
          : game.guess === game.lie
            ? 'You spotted the lie! +1 point'
            : 'They fooled you this time!'
      : mine
        ? 'Your friends are picking the lie.'
        : watching
          ? 'Watching this round'
          : submitted
            ? 'Guess locked. Waiting for the others.'
            : 'Pick the lie. The other two count as truths.'
  return (
    <section className="twoTruths">
      <div className="roundHead split">
        <h2>{games[twoTruths].name}</h2>
        {!!deadline && (
          <span role="timer" className={seconds <= 10 ? 'clock urgent' : 'clock'}>
            <Timer size={17} /> {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </span>
        )}
      </div>
      <div className="panel">
        <div className="truthBanner">
          {person ? (
            <img alt="" src={'/face-' + person.avatar + '.svg'} />
          ) : (
            <img alt="" src="/game-9.svg" />
          )}
          <div>
            {person && (
              <span className="label">
                Player {number} of {total}
              </span>
            )}
            <h1>{title}</h1>
            {!done && <p>{hint}</p>}
          </div>
        </div>
        <div className="truthBody">
          {writing &&
            (watching || submitted ? (
              <div className="truthWait" role="status">
                <Lock size={30} />
                <h2>{watching ? 'You’re watching' : 'Statements locked'}</h2>
                <p>
                  {watching
                    ? 'Join in on the next game.'
                    : 'Guessing starts when everyone finishes or time runs out.'}
                </p>
              </div>
            ) : (
              <Write disabled={locked} submit={(lines) => send('submitStatements', lines)} />
            ))}
          {game.statements?.map((line, i) => {
            const badge = markedLie === undefined ? '' : markedLie === i ? 'Lie' : 'Truth'
            const count = game.counts?.[i]
            const content = (
              <>
                <b>{'ABC'[i]}</b>
                <span>
                  {line}
                  {reveal && selected === i && <small>Your pick</small>}
                </span>
                {badge && (
                  <strong>
                    {badge}
                    {count !== undefined && (
                      <small>
                        {count} {count === 1 ? 'vote' : 'votes'}
                      </small>
                    )}
                  </strong>
                )}
              </>
            )
            const style = 'truthLine ' + badge.toLowerCase()
            return canGuess ? (
              <button
                key={i}
                className={style}
                aria-pressed={choice === i}
                disabled={locked}
                onClick={() => setChoice(i)}
              >
                {content}
              </button>
            ) : (
              <div key={i} className={style}>
                {content}
              </div>
            )
          })}
          {canGuess && (
            <button
              className="primary"
              disabled={locked || choice === undefined}
              onClick={() => send('guessLie', choice)}
            >
              <Lock size={17} /> Lock guess
            </button>
          )}
          {!!deadline && (
            <p className="muted" role="status">
              {game.responses} of {players.length - (writing ? 0 : 1)}{' '}
              {writing ? 'finished writing' : 'guesses in'}
            </p>
          )}
          {done &&
            (total ? (
              game.scores?.map(({ id, score }) => {
                const player = room.players.find((p) => p.id === id)
                return (
                  <div key={id} className="truthScore">
                    <img alt="" src={'/face-' + (player?.avatar ?? 0) + '.svg'} />
                    <strong>
                      {player?.name ?? 'Left the room'}
                      {room.me === id && ' (you)'}
                    </strong>
                    {score > 0 && score === game.scores?.[0].score && (
                      <Trophy aria-label="Winner" size={21} />
                    )}
                    <b>
                      {score} {score === 1 ? 'point' : 'points'}
                    </b>
                  </div>
                )
              })
            ) : (
              <p>Nobody submitted all three statements. Try another game.</p>
            ))}
          {reveal && host && (
            <button className="primary" disabled={disabled} onClick={() => send('next')}>
              {last ? 'See scores' : 'Next player'} <ArrowRight size={18} />
            </button>
          )}
          {done && host && (
            <button
              className="primary"
              disabled={disabled || room.players.filter((p) => p.online).length < 2}
              onClick={() => send('replay')}
            >
              <RotateCcw size={17} /> Play again
            </button>
          )}
          {(reveal || done) && !host && <p className="muted">Waiting for the host</p>}
        </div>
      </div>
      {host && (
        <button
          className="flat endgame"
          disabled={disabled}
          onClick={() => (done ? send('end') : confirmEnd())}
        >
          {done ? 'Back to lobby' : 'End game'}
        </button>
      )}
    </section>
  )
}
