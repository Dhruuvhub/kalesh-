import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { votesNeeded, type Action, type GridReview, type GridState } from './shared'

export type ReviewControls = {
  grid: GridState
  me: number
  disabled: boolean
  send: (action: Action, value?: unknown) => void
}

export function Disagree({
  grid,
  me,
  disabled,
  send,
  word,
  onVote,
}: ReviewControls & { word: string; onVote?: () => void }) {
  const entry = grid.words.find((w) => w.word === word)
  if (me < 0 || !entry || entry.by === me || entry.decision) return null
  const poll = grid.reviews?.find((r) => r.word === word)
  if (poll && (!poll.voters.includes(me) || poll.yes.includes(me) || poll.no.includes(me))) return null
  return (
    <button
      type="button"
      className="flat gridCross"
      disabled={disabled}
      aria-label={'Disagree with ' + word}
      title={'Vote to remove ' + word + ' (−' + word.length + ')'}
      onClick={() => {
        if (poll) send('reviewVote', { id: poll.id, yes: true })
        else send('challengeWord', { word })
        onVote?.()
      }}
    >
      <X size={16} strokeWidth={3} />
    </button>
  )
}

function Ballot({
  grid,
  me,
  disabled,
  send,
  poll,
  now,
}: ReviewControls & { poll: GridReview; now: number }) {
  const remove = poll.kind === 'remove'
  const appeal = poll.kind === 'appeal'
  const eligible = poll.voters.includes(me)
  const voted = poll.yes.includes(me) || poll.no.includes(me)
  const canVote = eligible && !voted
  const seconds = Math.max(0, Math.ceil((poll.deadline - now) / 1000))
  return (
    <div className="gridBallot">
      <div>
        <p>
          <b>{grid.players[poll.by].name}</b> · {appeal ? 'Restore' : remove ? 'Remove' : 'Count'}{' '}
          <strong>{poll.word}</strong> ({remove ? '−' : '+'}
          {poll.word.length})?
        </p>
        <small>
          {voted ? 'Voted · ' : ''}
          {poll.yes.length} of {votesNeeded(poll)} {votesNeeded(poll) === 1 ? 'vote' : 'votes'} needed ·{' '}
          {seconds}s
        </small>
      </div>
      {canVote && (
        <div className="row">
          <button
            className={remove ? 'coral' : 'mint'}
            disabled={disabled || !seconds}
            onClick={() => send('reviewVote', { id: poll.id, yes: true })}
          >
            {remove ? <X size={16} /> : <Check size={16} />} {remove ? 'Remove' : 'Approve'}
          </button>
          <button
            disabled={disabled || !seconds}
            onClick={() => send('reviewVote', { id: poll.id, yes: false })}
          >
            {remove ? 'Keep' : 'Reject'}
          </button>
        </div>
      )}
    </div>
  )
}

export function GridReviews({ serverTime, ...controls }: ReviewControls & { serverTime: number }) {
  const [now, setNow] = useState(serverTime)
  useEffect(() => {
    const start = performance.now()
    setNow(serverTime)
    const timer = window.setInterval(() => setNow(serverTime + performance.now() - start), 500)
    return () => window.clearInterval(timer)
  }, [serverTime])
  return (
    <div className="gridBallots" aria-label="Word votes">
      {controls.grid.reviews?.map((poll) => (
        <Ballot key={poll.id} poll={poll} now={now} {...controls} />
      ))}
    </div>
  )
}
