import { useState } from 'react'
import { LockKeyhole, Sparkles } from 'lucide-react'
import {
  friendly,
  groupName,
  matchStyle,
  truth,
  type Preferences,
  type Settings,
  type Action,
  type Lobby,
} from './shared'
import { Modal } from './Modal'
import './advanced.css'

type Controls = { room: Lobby; disabled: boolean; send: (action: Action, value?: unknown) => void }
function PairRequests({
  room,
  disabled,
  send,
  review,
  selected,
}: Controls & { review: (id: string) => void; selected?: string }) {
  return room.personal?.requests
    .filter((id) => id !== selected)
    .map((id) => (
      <div className="invitePair" key={id}>
        <b>{room.players.find((p) => p.id === id)?.name} invited you to pair.</b>
        <button type="button" disabled={disabled} className="mint" onClick={() => review(id)}>
          Review
        </button>
        <button
          type="button"
          disabled={disabled}
          className="flat"
          onClick={() => send('declinePair', id)}
        >
          Decline
        </button>
      </div>
    ))
}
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
  const { relationship, gender, partner } = form
  const online = room.players.filter((s) => s.online && s.id !== room.me)
  const paired = relationship === 'here'
  const confirming = !!partner && room.personal!.requests.includes(partner)
  const selected = online.find((p) => p.id === partner)
  return (
    <Modal title="Custom" close={close}>
      <form
        className="preferences"
        onSubmit={(e) => {
          e.preventDefault()
          if (disabled || (paired && !selected)) return
          send('preferences', { gender, relationship, partner })
          close()
        }}
      >
        <p>Your choices are private. Matches may appear in shared questions.</p>
        <PairRequests
          {...{ room, disabled, send }}
          selected={partner}
          review={(id) => set({ gender, relationship: 'here', partner: id })}
        />
        <label>
          Gender
          <select
            value={gender}
            onChange={(e) => set({ ...form, gender: e.target.value as Preferences['gender'] })}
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
              onChange={(e) => set({ ...form, partner: e.target.value })}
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
        <button className="primary" disabled={disabled || (paired && !selected)}>
          {confirming
            ? 'Confirm partner'
            : paired && (!room.personal?.confirmed || partner !== own.partner)
              ? 'Send partner request'
              : 'Save details'}
        </button>
      </form>
    </Modal>
  )
}

export function AdvancedSetup({
  room,
  disabled,
  send,
  update,
}: Controls & { update: (patch: Partial<Settings>) => void }) {
  const advanced = !!room.settings?.advanced
  const personal = room.personal
  const own = personal?.preferences
  const host = room.host === room.me
  const spicy = room.settings?.genre === 'Spicy'
  const [form, setForm] = useState<{ requested?: string } | undefined>(() =>
    personal && !own ? {} : undefined,
  )
  const online = room.players.filter((p) => p.online).length
  const name = (id: string) => room.players.find((p) => p.id === id)?.name
  return (
    <div className="advancedSetup">
      <div className="version">
        <h3>Play style</h3>
        {host ? (
          <div role="group" aria-label="Play style">
            <button
              disabled={disabled}
              aria-pressed={!advanced}
              onClick={() => update({ advanced: false })}
            >
              Standard
            </button>
            <button
              disabled={disabled}
              aria-pressed={advanced}
              onClick={() => update({ advanced: true })}
            >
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
            ·{' '}
            {personal
              ? room.game === truth
                ? 'Singles match automatically. Couples match only with each other.'
                : 'Everyone sees the same names in a vote. Unmatched groups play friendly.'
              : 'Questions adapt to your group size.'}
          </p>
          {spicy && (
            <div className="version roomMatching">
              <h3>Room matching</h3>
              {host ? (
                <div role="group" aria-label="Room matching">
                  <button
                    disabled={disabled}
                    aria-pressed={!!personal}
                    onClick={() => update({ custom: true })}
                  >
                    Custom
                  </button>
                  <button
                    disabled={disabled}
                    aria-pressed={!personal}
                    onClick={() => update({ custom: false })}
                  >
                    Play friendly
                  </button>
                </div>
              ) : (
                <b>{personal ? 'Custom' : 'Play friendly'}</b>
              )}
            </div>
          )}
          {personal && (
            <>
              {!form && (
                <PairRequests
                  {...{ room, disabled, send }}
                  review={(requested) => setForm({ requested })}
                />
              )}
              <div className="personal">
                <button
                  disabled={disabled}
                  className={own ? 'flat' : 'primary'}
                  onClick={() => setForm({})}
                >
                  <LockKeyhole size={15} />
                  {own ? 'Edit details' : 'Add details'}
                </button>
                {own && (
                  <b>
                    {own.partner
                      ? (personal.confirmed ? 'Paired with ' : 'Request sent to ') + name(own.partner)
                      : matchStyle(own) === 'friendly'
                        ? 'Friendly only'
                        : 'Open to matching'}
                  </b>
                )}
              </div>
              {host && personal.waiting > 0 && (
                <p role="status">
                  Waiting for {personal.waiting} {personal.waiting === 1 ? 'player' : 'players'} to
                  finish setup.
                </p>
              )}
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
  if (matchStyle(own) === 'friendly') return null
  return (
    <button className="flat comfortControl" disabled={disabled} onClick={() => send('optOut')}>
      <LockKeyhole size={15} />
      Switch to friendly
    </button>
  )
}
