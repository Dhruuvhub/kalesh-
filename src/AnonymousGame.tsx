import { useEffect, useState } from 'react'
import { ArrowRight, Check, Eye, EyeOff, Lock, Send, Timer } from 'lucide-react'
import {
  cardLimit,
  defaults,
  games,
  hotSeat,
  type Action,
  type CardView,
  type Lobby,
  type Settings,
} from './shared'
import './cards.css'

type Controls = { room: Lobby; disabled: boolean; send: (action: Action, value?: unknown) => void }
const ideas = {
  Fun: {
    Easy: ['A tiny habit nobody knows about…', 'What’s your most unusual snack combination?'],
    Medium: [
      'A time I pretended to know what I was doing…',
      'What’s the funniest excuse you’ve given a friend?',
    ],
    Hard: [
      'My most embarrassing attempt to impress someone…',
      'Which moment would you erase from a highlight reel of your life?',
    ],
  },
  Spicy: {
    Easy: ['My most unexpected crush…', 'What small gesture instantly gets your attention?'],
    Medium: ['A time I completely missed a hint…', 'What’s the most awkward way you’ve tried to flirt?'],
    Hard: [
      'One dating mistake I’d handle differently now…',
      'What’s something you were too nervous to tell a crush?',
    ],
  },
  Deep: {
    Easy: ['Something small that made my week…', 'What makes a place feel like home?'],
    Medium: [
      'One thing I wish friends understood about me…',
      'When did a friend surprise you by showing up?',
    ],
    Hard: [
      'An expectation I’m ready to let go of…',
      'What’s a difficult lesson that changed your mind?',
    ],
  },
} satisfies Record<Settings['genre'], Record<Settings['level'], [string, string]>>
const moreIdeas: typeof ideas = {
  Fun: {
    Easy: ['A snack I’ll never share…', 'What would your pet say about you?'],
    Medium: ['A made-up excuse I still use…', 'What skill did you pretend to have for too long?'],
    Hard: ['I still cringe when I remember…', 'What’s a joke you took seriously for way too long?'],
  },
  Spicy: {
    Easy: ['My oddly specific green flag…', 'What song would be on your date playlist?'],
    Medium: [
      'Something I did just to get noticed…',
      'What was your funniest misunderstanding with a crush?',
    ],
    Hard: ['A time I hid my feelings…', 'What would you tell someone you never got closure with?'],
  },
  Deep: {
    Easy: ['A small kindness I’ll always remember…', 'What’s one memory you’d like to relive?'],
    Medium: ['One habit I’m proud I changed…', 'What’s a belief you’ve recently reconsidered?'],
    Hard: [
      'Something I’m trying to forgive myself for…',
      'What expectation would you like to let go of?',
    ],
  },
}
const thirdIdeas: typeof ideas = {
  Fun: {
    Easy: ['A ridiculous nickname I gave something I own…', 'What would you name a boat?'],
    Medium: ['Something I misunderstood for years…', 'What ridiculous purchase do you secretly love?'],
    Hard: [
      'A lie that got much bigger than I meant it to…',
      'What’s the worst first impression you’ve made?',
    ],
  },
  Spicy: {
    Easy: ['My favourite cheesy line…', 'What’s an underrated date idea?'],
    Medium: ['A time I tried way too hard to look cool…', 'What’s your giveaway when you like someone?'],
    Hard: ['The bravest thing I’ve done for love…', 'What’s a relationship habit you want to change?'],
  },
  Deep: {
    Easy: ['One place where I feel entirely myself…', 'What little routine brings you peace?'],
    Medium: ['A choice I’d quietly make again…', 'What’s a goal you don’t talk about much?'],
    Hard: ['A truth I’m finally ready to admit…', 'What lesson did you have to learn twice?'],
  },
}

function Clock({ round }: { round: CardView }) {
  const [seconds, setSeconds] = useState(() => Math.ceil((round.deadline - round.now) / 1000))
  useEffect(() => {
    const end = performance.now() + round.deadline - round.now
    const tick = () => setSeconds(Math.max(0, Math.ceil((end - performance.now()) / 1000)))
    tick()
    const timer = window.setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [round.now, round.deadline])
  return (
    <span role="timer" className={seconds <= 10 ? 'clock urgent' : 'clock'}>
      <Timer size={19} />
      {seconds}s
    </span>
  )
}

function Compose({ room, disabled, send }: Controls) {
  const [draft, setDraft] = useState('')
  const round = room.cards!
  const chair = round.chair
  const { genre, level } = room.settings ?? defaults
  const hints = [ideas, moreIdeas, thirdIdeas]
  const [idea, setIdea] = useState(round.number - 1)
  const hint = hints[idea % hints.length][genre][level][chair ? 1 : 0]
  const label = chair ? 'Your question' : 'Your confession'
  const count = Array.from(draft).length
  return (
    <form
      className="compose"
      onSubmit={(e) => {
        e.preventDefault()
        if (draft.trim() && !disabled) send('submitCard', draft)
      }}
    >
      <div className="split">
        <label htmlFor="note">{label}</label>
        <span className="muted">
          {count} / {cardLimit}
        </span>
      </div>
      <textarea
        id="note"
        aria-describedby="cardPrivacy"
        rows={3}
        placeholder={hint}
        value={draft}
        autoComplete="off"
        onChange={(e) => setDraft(Array.from(e.target.value).slice(0, cardLimit).join(''))}
      />
      <p className="muted" id="cardPrivacy">
        {chair
          ? 'Only the seated player previews your question. They can share it with the group.'
          : 'The group sees shuffled cards without names.'}{' '}
        Friends may guess who wrote yours. Leave out identifying details.
      </p>
      <button
        type="button"
        className="flat newIdea"
        disabled={!!draft}
        onClick={() => setIdea((i) => i + 1)}
      >
        Another idea
      </button>
      <details className="retention">
        <summary>How cards are stored</summary>
        <p>
          The server temporarily stores cards separately from player names. Skipped cards and finished
          rounds are cleared from the live game. On Cloudflare, backups may retain them for up to 30
          days.
        </p>
      </details>
      <div className="row">
        <button
          type="button"
          className="flat"
          disabled={disabled}
          onClick={() => send('submitCard', null)}
        >
          Pass
        </button>
        <button className="primary" type="submit" disabled={disabled || !draft.trim()}>
          <Send size={17} />
          {chair ? 'Send question' : 'Send confession'}
        </button>
      </div>
    </form>
  )
}

function Card({ room, send, disabled }: Controls) {
  const r = room.cards!
  const preview = r.phase === 'review'
  const seated = r.chair?.id === room.me
  const host = room.host === room.me
  const [hidden, setHidden] = useState(false)
  if (preview && !seated)
    return (
      <div className="cardWait" role="status">
        <Lock />
        <h2>Private preview</h2>
        <p>{r.chair?.name} can share a question or skip it.</p>
      </div>
    )
  return (
    <div className="reading">
      <span className="label">
        {preview ? 'Only you can see this' : r.chair ? 'Shared with the group' : 'Anonymous confession'}
      </span>
      <blockquote aria-live="polite">{hidden ? 'Card hidden' : r.text}</blockquote>
      <div className="row">
        {preview ? (
          <>
            <button disabled={disabled} onClick={() => send('discardCard')}>
              Skip privately
            </button>
            <button className="primary" disabled={disabled} onClick={() => send('shareCard')}>
              Share with group
            </button>
          </>
        ) : (
          <>
            <button className="flat" onClick={() => setHidden(!hidden)}>
              {hidden ? (
                <>
                  <Eye size={17} />
                  Show card
                </>
              ) : (
                <>
                  <EyeOff size={17} />
                  Hide for me
                </>
              )}
            </button>
            {seated ? (
              <button className="primary" disabled={disabled} onClick={() => send('discardCard')}>
                Done answering <Check size={17} />
              </button>
            ) : host ? (
              <button disabled={disabled} className="primary" onClick={() => send('discardCard')}>
                {r.chair ? 'Dismiss question' : 'Next confession'} <ArrowRight size={17} />
              </button>
            ) : null}
          </>
        )}
      </div>
      <p className="muted">
        {preview
          ? 'Share only if you want to answer out loud.'
          : r.chair
            ? seated
              ? 'Answer out loud when you’re ready.'
              : 'The seated player can answer out loud.'
            : 'The host moves to the next card.'}
      </p>
    </div>
  )
}

export function AnonymousGame({
  room,
  disabled,
  send,
  confirmEnd,
}: Controls & { confirmEnd: () => void }) {
  const r = room.cards!
  const hot = room.game === hotSeat
  const seated = room.me === r.chair?.id
  const host = room.host === room.me
  const collecting = r.phase === 'collect'
  const done = r.phase === 'done'
  const last = done && r.number === r.rounds
  const online = room.players.filter((s) => s.online).length
  const { genre, level } = room.settings ?? defaults
  const [confirm, setConfirm] = useState(false)
  const reason = {
    insufficient: hot
      ? 'Fewer than two questions came in. Nothing was shown.'
      : 'Fewer than three confessions came in. Nothing was shown.',
    departed: 'A player left the round. The remaining cards were cleared.',
    expired: 'The cards expired after five minutes of inactivity.',
    complete: hot ? 'All questions have been answered or skipped.' : 'That was the last confession.',
    ended: 'The remaining cards were discarded.',
  }
  const title = done
    ? last
      ? 'That’s a wrap!'
      : hot
        ? 'Turn complete'
        : 'Round complete'
    : !r.participating
      ? 'Game in progress'
      : hot
        ? seated
          ? 'You’re in the hot seat!'
          : r.chair?.name + ' is in the hot seat'
        : collecting
          ? 'Spill a secret'
          : 'Between us'
  return (
    <section className={'game cardsGame ' + (hot ? 'hot' : 'confess')}>
      <div className="split roundHead">
        <h2>{games[room.game!].name}</h2>
        <span className="label">
          {hot ? 'Turn' : 'Round'} {r.number} / {r.rounds}
        </span>
      </div>
      <div className="panel stage">
        <div className="cardBanner">
          <div className="split">
            <span className="tag">
              {genre} · {level}
            </span>
            {collecting ? (
              <Clock round={r} />
            ) : (
              <span className="label">
                <Lock size={14} /> Anonymous
              </span>
            )}
          </div>
          <div className="cardHeading">
            <img
              src={
                hot && r.chair && !done
                  ? '/face-' + r.chair.avatar + '.svg'
                  : '/game-' + room.game + '.svg'
              }
              alt=""
            />
            <h1>{title}</h1>
          </div>
        </div>
        {done ? (
          <div className="cardWait" role="status">
            <p>{reason[r.ending!]}</p>
            {host ? (
              <>
                <button
                  className="primary"
                  disabled={disabled || online < 3}
                  onClick={() => send(last ? 'replay' : 'next')}
                >
                  {last ? 'Play again' : hot ? 'Next player' : 'Next round'} <ArrowRight size={18} />
                </button>
                {online < 3 && <p>Three connected players are needed.</p>}
              </>
            ) : (
              <p>Waiting for the host…</p>
            )}
          </div>
        ) : !r.participating ? (
          <div className="cardWait">
            <p>You’ll join {r.number === r.rounds ? 'the next game' : 'next round'}.</p>
          </div>
        ) : !collecting ? (
          <Card room={room} send={send} disabled={disabled} />
        ) : seated || r.submitted ? (
          <div className="cardWait" role="status">
            <Lock />
            <h2>{seated ? 'Your friends are writing…' : 'You’re all set!'}</h2>
            <p>
              {seated
                ? 'You’ll see each question privately first. Share it or skip it.'
                : 'Waiting for the round to close. The room won’t show individual responses.'}
            </p>
          </div>
        ) : (
          <Compose room={room} send={send} disabled={disabled} />
        )}
      </div>
      <div className="cardFooter row">
        {!done &&
          (host || seated) &&
          (!confirm ? (
            <button className="flat" disabled={disabled} onClick={() => setConfirm(true)}>
              {hot ? 'End turn' : 'End round'}
            </button>
          ) : (
            <>
              <span>Discard all remaining cards?</span>
              <button onClick={() => setConfirm(false)}>Cancel</button>
              <button className="coral" disabled={disabled} onClick={() => send('endTurn')}>
                Discard all
              </button>
            </>
          ))}
        {host && !confirm && (
          <button
            className={last ? 'button' : 'flat'}
            disabled={disabled}
            onClick={() => (last ? send('end') : confirmEnd())}
          >
            {last ? 'Back to lobby' : 'End game'}
          </button>
        )}
      </div>
    </section>
  )
}
