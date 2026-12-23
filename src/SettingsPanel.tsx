import { Armchair, PhoneCall, Flame, Smile, Heart } from 'lucide-react'
import {
  defaults,
  genres,
  levels,
  truth,
  hotSeat,
  roundOptions,
  cardGame,
  type Lobby,
  type Settings,
  type Action,
} from './shared'
import { ModePicker } from './Choices'
import { AdvancedSetup } from './Advanced'
import './truth.css'

export function SettingsPanel({
  room,
  send,
  disabled,
  rounds,
  setRounds,
}: {
  rounds: number
  setRounds: (value: number) => void
  room: Lobby
  send: (action: Action, value?: unknown) => void
  disabled: boolean
}) {
  const host = room.host === room.me
  const config = room.settings ?? defaults
  const update = (patch: Partial<Settings>) => send('settings', { ...config, ...patch })
  const icons = [Smile, Flame, Heart]
  const place =
    config.place === 'call'
      ? 'On a call'
      : config.place === 'together'
        ? 'Sitting together'
        : 'Waiting for host'
  return (
    <>
      <div className="pack panel">
        {!cardGame(room.game) && (
          <AdvancedSetup
            key={String(config.genre) + String(config.advanced)}
            room={room}
            send={send}
            disabled={disabled}
            choose={(advanced) => update({ advanced })}
          />
        )}
        {room.game === truth && (
          <div className="where">
            <h3>How are you playing?</h3>
            {host ? (
              <div role="group" aria-label="Play setting">
                <button
                  disabled={disabled}
                  aria-pressed={config.place === 'together'}
                  onClick={() => update({ place: 'together' })}
                >
                  <Armchair size={21} />
                  Sitting together
                </button>
                <button
                  disabled={disabled}
                  aria-pressed={config.place === 'call'}
                  onClick={() => update({ place: 'call' })}
                >
                  <PhoneCall size={20} />
                  On a call
                </button>
              </div>
            ) : (
              <b>{place}</b>
            )}
          </div>
        )}
        <div className="packOptions">
          <div>
            <h3>Genre</h3>
            {host ? (
              <div role="group" aria-label="Genre">
                {genres.map((genre, i) => {
                  const Icon = icons[i]
                  return (
                    <button
                      key={genre}
                      disabled={disabled}
                      aria-pressed={config.genre === genre}
                      onClick={() => update({ genre })}
                    >
                      <Icon size={17} />
                      {genre}
                    </button>
                  )
                })}
              </div>
            ) : (
              <b>{config.genre}</b>
            )}
          </div>
          <div>
            <h3>Difficulty</h3>
            {host ? (
              <div role="group" aria-label="Difficulty">
                {levels.map((level) => (
                  <button
                    key={level}
                    disabled={disabled}
                    aria-pressed={config.level === level}
                    onClick={() => update({ level })}
                  >
                    {level}
                  </button>
                ))}
              </div>
            ) : (
              <b>{config.level}</b>
            )}
          </div>
          {host && (
            <div className="lengths">
              <h3>{room.game === truth || room.game === hotSeat ? 'Turns' : 'Rounds'}</h3>
              <div role="group" aria-label="Rounds">
                {roundOptions.map((n) => (
                  <button key={n} aria-pressed={n === rounds} onClick={() => setRounds(n)}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        {cardGame(room.game) ? (
          <p className="cardHelp">
            Genre and difficulty give the group writing ideas. Players write their own cards, always
            without names.
          </p>
        ) : (
          room.game !== truth && (
            <ModePicker
              mode={room.mode!}
              host={host}
              disabled={disabled}
              choose={(mode) => send('mode', mode)}
            />
          )
        )}
      </div>
    </>
  )
}
