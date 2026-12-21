import { Check, Eye, EyeOff } from 'lucide-react'
import { sides, type Options, type Mode, type Side, type RoundView } from './shared'
import './choices.css'

export const modeLabel = (mode: Mode) => (mode === 'classic' ? 'Named' : 'Anonymous')
export function privacyNotice(mode?: Mode) {
  if (mode === 'anonymous')
    return 'Only totals are shown. In small groups, friends may still infer your answer.'
  if (mode === 'classic') return 'Everyone will see your name beside your answer at the reveal.'
  return 'Pick one. Your friends will see which side you chose.'
}

export function ModePicker({
  mode,
  host,
  disabled,
  choose,
}: {
  mode: Mode
  host: boolean
  disabled: boolean
  choose: (next: Mode) => void
}) {
  return (
    <div className="modePicker">
      {host ? (
        <button
          className="privacySwitch"
          role="switch"
          aria-checked={mode === 'classic'}
          aria-label="Show names at reveal"
          disabled={disabled}
          onClick={() => choose(mode === 'classic' ? 'anonymous' : 'classic')}
        >
          <span>
            <EyeOff size={17} /> Anonymous
          </span>
          <span>
            <Eye size={17} /> Named
          </span>
        </button>
      ) : (
        <b>{modeLabel(mode)} mode</b>
      )}
      <p aria-live="polite">{privacyNotice(mode)}</p>
    </div>
  )
}

export function Choices({
  options,
  chosen,
  choose,
  disabled,
}: {
  options: Options
  chosen: string
  choose: (side: Side) => void
  disabled: boolean
}) {
  return (
    <div className="sides" role="group" aria-label="Choose your answer">
      {sides.map((key, i) => (
        <button
          key={key}
          disabled={disabled}
          aria-pressed={chosen === key}
          aria-label={options[i]}
          onClick={() => choose(key)}
        >
          <span className="letter" aria-hidden="true">
            {chosen === key ? <Check size={21} /> : key.toUpperCase()}
          </span>
          <span>{options[i]}</span>
        </button>
      ))}
    </div>
  )
}

export function ChoiceReveal({
  round,
  mode,
  dilemma,
}: {
  round: RoundView
  mode?: Mode
  dilemma: boolean
}) {
  const { a, b } = round.counts!
  const total = a + b
  const first = total ? Math.round((100 * a) / total) : 0
  const split = [first, total ? 100 - first : 0]
  return (
    <div className="choiceReveal">
      <span className="tag">{mode ? modeLabel(mode) : 'Room results'}</span>
      <h1 role="status">
        {!total
          ? 'No answers this round'
          : !dilemma
            ? round.prompt
            : a === b
              ? 'An even split!'
              : a * b === 0
                ? 'All on one side!'
                : 'Here’s the split!'}
      </h1>
      {!total ? (
        <p>Everyone passed or ran out of time.</p>
      ) : (
        <>
          <div className="sides resultsGrid">
            {sides.map((key, i) => {
              const count = round.counts![key]
              const people = round.nominees.filter((p) => round.groups?.[key].includes(p.id))
              return (
                <div className="sideResult" key={key}>
                  <h2>{round.options![i]}</h2>
                  <div>
                    <div className="split share">
                      <strong>{split[i]}%</strong>
                      <b>
                        {count} {count === 1 ? 'answer' : 'answers'}
                      </b>
                    </div>
                    <div className="bar" aria-hidden="true">
                      <div style={{ width: split[i] + '%' }} />
                    </div>
                    {round.groups && (
                      <div className="team">
                        {people.map((p) => (
                          <span key={p.id}>
                            <img src={'/face-' + p.avatar + '.svg'} alt="" />
                            {p.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          <p className="muted">
            {total} {total === 1 ? 'answer' : 'answers'} · Passes and timeouts excluded
          </p>
        </>
      )}
    </div>
  )
}
