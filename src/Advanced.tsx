import { useState } from 'react'
import { LockKeyhole, Sparkles } from 'lucide-react'
import { friendly, groupName, truth, type Preferences, type Action, type Lobby } from './shared'
import { Modal } from './Modal'
import './advanced.css'

type Controls = { room: Lobby; disabled: boolean; send: (action: Action, value?: unknown) => void }
function PreferencesForm({
  room,
  send,
  disabled,
  requested,
  close,
}: Controls & { requested?: string; close: () => void }) {
  const own = room.personal!.preferences ?? friendly
  const [form, set] = useState<Preferences>(
    requested ? { ...friendly, gender: own.gender, relationship: 'here', partner: requested } : own,
  )
  const { relationship, gender, partner, adult } = form
  const online = room.players.filter((s) => s.online && s.id !== room.me)
  const paired = relationship === 'here'
  const available = paired || (relationship === 'single' && (gender === 'man' || gender === 'woman'))
  const confirming = !!partner && room.personal!.requests.includes(partner)
  const selected = online.find((p) => p.id === partner)
  return (
    <Modal title="My preferences" close={close}>
      <form
        className="preferences"
        onSubmit={(e) => {
          e.preventDefault()
          if (disabled || (paired && !selected)) return
          send('preferences', form)
          close()
        }}
      >
        <p>
          Only you see these settings. A partner request shows your name to that person. The group can
          see shared prompts and may guess matches.
        </p>
        <label>
          Gender
          <select
            value={gender}
            onChange={(e) =>
              set({
                ...form,
                gender: e.target.value as Preferences['gender'],
                adult: false,
                comfort: 'friendly',
              })
            }
          >
            <option value="skip">Prefer not to say</option>
            <option value="man">Male</option>
            <option value="woman">Female</option>
            <option value="other">Non-binary</option>
          </select>
        </label>
        <label>
          Relationship
          <select
            value={relationship}
            onChange={(e) =>
              set({ ...friendly, gender, relationship: e.target.value as Preferences['relationship'] })
            }
          >
            <option value="private">Prefer not to say</option>
            <option value="single">Single</option>
            <option value="here">My partner is here</option>
            <option value="away">My partner isn’t here</option>
          </select>
        </label>
        {paired && (
          <label>
            Partner
            <select
              value={partner ?? ''}
              required
              onChange={(e) =>
                set({ ...form, partner: e.target.value, adult: false, comfort: 'friendly' })
              }
            >
              <option value="">Choose a player</option>
              {online.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {available ? (
          <label className="consent">
            <input
              type="checkbox"
              checked={adult}
              onChange={(e) =>
                set({
                  ...form,
                  adult: e.target.checked,
                  comfort: e.target.checked ? (paired ? 'partner' : 'open') : 'friendly',
                })
              }
            />
            <span>
              I’m 18+ and want Spicy prompts{' '}
              {paired
                ? 'only with my confirmed partner'
                : 'with opted-in single ' + (gender === 'man' ? 'women' : 'men')}
              .
            </span>
          </label>
        ) : (
          <p>
            {relationship === 'single'
              ? 'Choose Male or Female for opposite-gender matching, or stay friendly.'
              : 'You’ll get friendly prompts.'}
          </p>
        )}
        {available && (
          <p>
            Unchecked means friendly only. Both people must opt in. You can switch to friendly during
            play.
          </p>
        )}
        <button className="primary" disabled={disabled || (paired && !selected)}>
          {confirming
            ? 'Confirm partner'
            : paired && (!room.personal?.confirmed || partner !== own.partner)
              ? 'Send partner request'
              : 'Save preferences'}
        </button>
      </form>
    </Modal>
  )
}

export function AdvancedSetup({
  room,
  disabled,
  send,
  choose,
}: Controls & { choose: (value: boolean) => void }) {
  const [form, setForm] = useState<{ requested?: string }>()
  const advanced = !!room.settings?.advanced
  const personal = room.personal
  const own = personal?.preferences
  const online = room.players.filter((p) => p.online).length
  const name = (id: string) => room.players.find((p) => p.id === id)?.name
  return (
    <div className="advancedSetup">
      <div className="version">
        <h3>Play style</h3>
        {room.host === room.me ? (
          <div role="group" aria-label="Play style">
            <button disabled={disabled} aria-pressed={!advanced} onClick={() => choose(false)}>
              Standard
            </button>
            <button disabled={disabled} aria-pressed={advanced} onClick={() => choose(true)}>
              <Sparkles size={16} />
              Advanced
            </button>
          </div>
        ) : (
          <b>{advanced ? 'Advanced' : 'Standard'}</b>
        )}
      </div>
      {advanced && (
        <div className="matchSetup">
          <p>
            <strong>{online >= 2 ? groupName(online) + ' · ' + online + ' players' : 'Advanced'}</strong>{' '}
            · Questions adapt to your group size.{' '}
            {personal
              ? room.game === truth
                ? 'Spicy matches need two opt-ins. Custom prompts get a private review.'
                : 'Everyone votes on the same question. If anyone lacks a match, the group gets friendly prompts.'
              : 'Choose Spicy for optional matching.'}
          </p>
          {personal && (
            <>
              {personal.requests.map((id) => (
                <div className="invitePair" key={id}>
                  <b>{name(id)} invited you to pair.</b>
                  <button
                    disabled={disabled}
                    className="mint"
                    onClick={() => setForm({ requested: id })}
                  >
                    Review
                  </button>
                  <button disabled={disabled} className="flat" onClick={() => send('declinePair', id)}>
                    Decline
                  </button>
                </div>
              ))}
              <div className="personal">
                <button disabled={disabled} className={own ? '' : 'primary'} onClick={() => setForm({})}>
                  <LockKeyhole size={15} />
                  My preferences
                </button>
                {!own ? (
                  <button
                    className="flat"
                    disabled={disabled}
                    onClick={() => send('preferences', friendly)}
                  >
                    Play friendly
                  </button>
                ) : (
                  <b>
                    {own.partner
                      ? (personal.confirmed ? 'Paired with ' : 'Request sent to ') +
                        name(own.partner) +
                        (own.comfort === 'friendly' ? ' · Friendly' : '')
                      : own.comfort === 'friendly'
                        ? 'Friendly only'
                        : 'Open to matching'}
                  </b>
                )}
              </div>
              <p role="status">
                {personal.waiting
                  ? personal.waiting + ' still choosing preferences or friendly play.'
                  : 'Everyone has chosen. Unconfirmed matches stay friendly.'}
              </p>
              {form && (
                <PreferencesForm
                  {...{ room, disabled, send }}
                  requested={form.requested}
                  close={() => setForm(undefined)}
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}

export function ComfortControl({ room, send, disabled }: Controls) {
  const own = room.personal?.preferences
  if (!own || own.comfort === 'friendly') return null
  return (
    <button className="flat comfortControl" disabled={disabled} onClick={() => send('optOut')}>
      <LockKeyhole size={15} />
      Switch to friendly
    </button>
  )
}
