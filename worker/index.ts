import { DurableObject } from 'cloudflare:workers'
import {
  capacity,
  cardGame,
  codePattern,
  games,
  playable,
  mostLikely,
  rather,
  truth,
  wordGrid,
  twoTruths,
  guessOptions,
  defaultGuessSeconds,
  liveGame,
  defaultGridSize,
  gridSizes,
  type GridState,
  genres,
  levels,
  defaults,
  privateSetup,
  type Preferences,
  type Settings,
  roundOptions,
  type Mode,
  type Lobby,
} from '../src/shared'
import { begin, vote, reconcile, roundView, type Match } from './rounds'
import { personalView, setPreferences, decline, withdraw } from './matching'
import { beginGrid, placeLetter, reconcileGrid, reviewAction, settleReviews } from './grid'
import {
  beginTruths,
  nextTruths,
  settleTruths,
  truthsAction,
  truthsView,
  type TruthsGame,
} from './two-truths'

import {
  type Turn,
  createTurn,
  spin,
  playerAction,
  suggest,
  sendPrompt,
  reconcileTurn,
  turnView,
} from './turns'

import { beginCards, cardCommand, cardView, settleCards, type CardRound, type Queue } from './cards'
interface Env {
  ROOMS: DurableObjectNamespace<Room>
  ENTRY_LIMIT: RateLimit
}
interface Seat {
  preferences?: Preferences
  id: string
  name: string
  avatar: number
  digest: string
  connection: string | null
  away: number | null
  ready: boolean
}
interface State {
  code: string
  host: string
  seats: Seat[]
  locked: boolean
  game: number | null
  gridSize?: number
  grid?: GridState
  truths?: TruthsGame
  guessSeconds?: number
  cards?: CardRound
  match?: Match
  interrupted?: boolean
  mode?: Mode
  settings?: Settings
  turn?: Turn
  bags?: Record<string, string[]>
  expires: number
}

const life = 2 * 60 * 60 * 1000
const hostGrace = 30_000
const seatGrace = 60_000
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function randomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => alphabet[n % 32]).join('')
}
async function hash(token: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
}
function json(data: unknown, status = 200, cookie?: string) {
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (cookie) headers.set('Set-Cookie', cookie)
  return Response.json(data, { status, headers })
}
function fail(error: string, status = 400) {
  return json({ error }, status)
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url)
    const route = /^\/api\/rooms(?:\/([A-Z2-9]{6})\/(join|session|socket|action))?$/.exec(url.pathname)
    if (!route || (route[1] && !codePattern.test(route[1]))) return fail('Check your room code.', 404)
    const op = route[2] || 'create'
    if (request.method !== (['session', 'socket'].includes(op) ? 'GET' : 'POST'))
      return fail('Wrong method.', 405)
    if (op !== 'session' && request.headers.get('Origin') !== url.origin)
      return fail('Open Kalesh directly.', 403)
    if (op === 'socket' && request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return fail('Socket required.', 426)
    if (op === 'create' || op === 'join') {
      const key = request.headers.get('CF-Connecting-IP') || 'local'
      if (!(await env.ENTRY_LIMIT.limit({ key })).success)
        return fail('Too many attempts. Try again in a minute.', 429)
    }
    let payload = ''
    if (request.method === 'POST') {
      if (
        !request.headers.get('Content-Type')?.startsWith('application/json') ||
        !request.headers.has('Content-Length') ||
        Number(request.headers.get('Content-Length')) > 1024
      )
        return fail('Send a short JSON request.', 413)
      payload = await request.text()
    }
    for (let i = 0; i < 4; i++) {
      const code = route[1] || randomCode()
      const headers = new Headers(request.headers)
      headers.set('x-room-code', code)
      const res = await env.ROOMS.getByName(code).fetch(url.href, {
        method: request.method,
        headers,
        body: request.method === 'POST' ? payload : undefined,
      })
      if (op !== 'create' || res.status !== 409) return res
    }
    return fail('Could not reserve a room. Please try again.', 503)
  },
} satisfies ExportedHandler<Env>

export class Room extends DurableObject<Env> {
  private state?: State
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.state = ctx.storage.kv.get<State>('room')
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }
  // Synchronous KV calls and room writes share the same SQLite transaction.
  private queue: Queue = {
    read: () => this.ctx.storage.kv.get<string[]>('anonymousCards') ?? [],
    write: (texts) => this.ctx.storage.kv.put('anonymousCards', texts),
    clear: () => this.ctx.storage.kv.delete('anonymousCards'),
  }
  private sockets() {
    return this.ctx.getWebSockets()
  }
  private view(room: State, me: string): Lobby {
    return {
      code: room.code,
      me,
      host: room.host,
      locked: room.locked,
      game: room.game,
      gridSize: room.gridSize,
      grid: room.grid,
      truths: room.truths && truthsView(room.truths, me, Date.now()),
      guessSeconds: room.guessSeconds,
      reviewTime: room.grid?.reviews?.length ? Date.now() : undefined,
      cards: room.cards && cardView(room.cards, this.queue, me),
      mode: playable(room.game)
        ? (room.mode ?? (room.game === rather ? 'classic' : 'anonymous'))
        : undefined,
      settings: room.settings ?? defaults,
      personal: privateSetup(room.settings) ? personalView(room.seats, me) : undefined,
      turn: room.turn && turnView(room.turn, me),
      round: room.match && roundView(room.match, me),
      interrupted: room.interrupted,
      players: room.seats.map(({ id, name, avatar, ready, connection }) => ({
        id,
        name,
        avatar,
        ready,
        online: !!connection,
      })),
    }
  }
  // Synchronous SQLite-backed storage keeps updates ordered, including concurrent joins.
  private save(room: State, ack?: { player: string; round: string }) {
    if (!room.seats.length || room.expires <= Date.now()) {
      this.state = undefined
      this.ctx.storage.kv.delete('room')
      this.queue.clear()
      void this.ctx.storage.deleteAlarm()
      for (const ws of this.sockets()) ws.close(4002, 'Room closed')
      return
    }
    if (!privateSetup(room.settings) && room.bags) {
      for (const key of Object.keys(room.bags))
        if (key.startsWith('advanced:') && /(single|couple)$/.test(key)) delete room.bags[key]
    }
    for (const seat of room.seats) {
      if (!privateSetup(room.settings)) delete seat.preferences
      else if (seat.preferences?.partner && !room.seats.some((p) => p.id === seat.preferences?.partner))
        withdraw(room.seats, seat)
    }
    const online = room.seats.find((s) => s.connection)
    const host = room.seats.find((s) => s.id === room.host)
    if (!host || (online && host.away && host.away + hostGrace <= Date.now()))
      room.host = (online || room.seats[0]).id
    if (room.match && !reconcile(room.match, room.seats, Date.now())) {
      room.match = undefined
      room.interrupted = true
    }
    if (room.turn) {
      if (room.seats.length < 2) {
        room.turn = undefined
        room.interrupted = true
      } else reconcileTurn(room.turn, room.seats, Date.now(), room.settings)
    }
    if (room.cards) settleCards(room.cards, this.queue, room.seats, Date.now())
    if (room.truths && !settleTruths(room.truths, room.seats, Date.now())) {
      room.truths = undefined
      room.interrupted = true
    }
    if (room.grid && !reconcileGrid(room.grid, room.seats)) {
      room.grid = undefined
      room.interrupted = true
    }
    let due = room.match?.phase === 'voting' ? Math.min(room.expires, room.match.deadline) : room.expires
    if (room.grid?.reviews?.length) {
      settleReviews(room.grid, Date.now())
      for (const review of room.grid.reviews) due = Math.min(due, review.deadline)
    }
    if (room.cards?.deadline) due = Math.min(due, room.cards.deadline)
    if (room.truths?.deadline) due = Math.min(due, room.truths.deadline)
    if (room.turn?.nextSpinAt) due = Math.min(due, room.turn.nextSpinAt)
    if (room.turn?.phase === 'spinning') due = Math.min(due, room.turn.stopsAt)
    for (const seat of room.seats) {
      if (seat.away)
        due = Math.min(due, seat.away + (online && seat.id === room.host ? hostGrace : seatGrace))
    }
    this.ctx.storage.kv.put('room', room)
    this.state = room
    void this.ctx.storage.setAlarm(due)
    for (const ws of this.sockets()) {
      const { id, connection } = ws.deserializeAttachment()
      const seat = room.seats.find((s) => s.id === id)
      if (!seat) ws.close(4003, 'Seat removed')
      else if (seat.connection !== connection) ws.close(4001, 'Opened in another tab')
      // An individual submission or pass should not signal activity to other sockets.
      else if (ws.readyState === 1 && (!ack || ack.round !== room.cards?.id || ack.player === id))
        ws.send(JSON.stringify(this.view(room, id)))
    }
  }
  private prune(alarm = false) {
    const room = this.state
    if (!room) return
    const now = Date.now()
    const before = room.seats.length
    room.seats = room.seats.filter((s) => !s.away || s.away + seatGrace > now)
    const host = room.seats.find((s) => s.id === room.host)
    if (
      alarm ||
      room.grid?.reviews?.some((r) => r.deadline <= now) ||
      (room.cards?.deadline && room.cards.deadline <= now) ||
      (room.truths?.deadline && room.truths.deadline <= now) ||
      (room.turn?.phase === 'spinning' && room.turn.stopsAt <= now) ||
      (room.turn?.nextSpinAt && room.turn.nextSpinAt <= now) ||
      (room.match?.phase === 'voting' && room.match.deadline <= now) ||
      room.expires <= now ||
      before !== room.seats.length ||
      (host?.away && host.away + hostGrace <= now && room.seats.some((s) => s.connection))
    )
      this.save(room)
  }
  async alarm() {
    this.prune(true)
  }

  async fetch(req: Request) {
    const url = new URL(req.url)
    const op = url.pathname.split('/').pop()
    const code = req.headers.get('x-room-code')!
    const cookie = (value: string) =>
      'seat=' +
      value +
      '; Path=/api/rooms/' +
      code +
      '/; HttpOnly; SameSite=Strict' +
      (url.protocol === 'https:' ? '; Secure' : '') +
      (value ? '' : '; Max-Age=0')
    const token = req.headers.get('Cookie')?.match(/(?:^|;\s*)seat=([a-f0-9-]+)/)?.[1]
    const digest = token ? await hash(token) : undefined
    const data = req.method === 'POST' ? await req.json<Record<string, unknown>>().catch(() => null) : {}
    if (!data || typeof data !== 'object') return fail('Invalid request.')
    const joining = op === 'rooms' || op === 'join'
    const secret = joining ? crypto.randomUUID() : ''
    const newDigest = joining ? await hash(secret) : ''
    // No await between reading the room and committing a validated change.
    this.prune()
    const now = Date.now()
    if (op === 'rooms' && this.state) return fail('Code in use.', 409)
    if (op !== 'rooms' && !this.state)
      return fail('Room not found. Check the code or ask for a fresh invite.', 404)
    const room: State = this.state || {
      code,
      host: '',
      seats: [],
      game: null,
      locked: false,
      expires: now + life,
    }
    const me = room.seats.find((s) => s.digest === digest)

    if (joining) {
      if (me) return json({ code })
      if (room.locked) return fail('The host has locked this room.', 423)
      if (room.seats.length >= capacity) return fail('This room is full.', 409)
      const name =
        typeof data.name === 'string' ? data.name.normalize('NFKC').trim().replace(/\s+/g, ' ') : ''
      if (!name || name.length > 16 || /[\p{Cc}\p{Cf}]/u.test(name))
        return fail('Use a nickname of 1–16 characters.')
      const avatar = data.avatar
      if (typeof avatar !== 'number' || !Number.isInteger(avatar) || avatar < 0 || avatar > 6)
        return fail('Pick an avatar.')
      if (room.seats.some((s) => s.name.toLowerCase() === name.toLowerCase()))
        return fail('That nickname is taken. Pick another one.', 409)
      const id = crypto.randomUUID()
      room.seats.push({ id, name, avatar, digest: newDigest, connection: null, away: now, ready: false })
      if (!room.host) room.host = id
      room.expires = now + life
      this.save(room)
      return json({ code }, 201, cookie(secret))
    }
    if (!me) return fail('Join the room to continue.', 401)
    if (op === 'session') return json({ code })
    if (op === 'socket') {
      const [client, server] = Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(server)
      me.connection = crypto.randomUUID()
      me.away = null
      server.serializeAttachment({ id: me.id, connection: me.connection })
      this.save(room)
      return new Response(null, { status: 101, webSocket: client })
    }
    const { action, value, roundId } = data
    const match = room.match
    const turn = room.turn
    const cards = room.cards
    const grid = room.grid
    const truths = room.truths
    const active = match ?? turn ?? cards ?? grid ?? truths
    const personalAction = action === 'submitStatements' || action === 'guessLie'
    const reviewing =
      action === 'claimWord' ||
      action === 'challengeWord' ||
      action === 'appealWord' ||
      action === 'reviewVote'
    const cardAction =
      action === 'submitCard' ||
      action === 'endTurn' ||
      action === 'shareCard' ||
      action === 'discardCard'
    if (
      (action === 'settings' ||
        action === 'guessSeconds' ||
        action === 'gridSize' ||
        action === 'select' ||
        action === 'mode' ||
        action === 'ready' ||
        action === 'start') &&
      active
    )
      return fail('A game is already running.', 409)
    if (
      cardAction ||
      personalAction ||
      reviewing ||
      action === 'place' ||
      action === 'vote' ||
      action === 'next' ||
      action === 'end' ||
      action === 'replay' ||
      action === 'spin' ||
      action === 'suggest' ||
      action === 'sendPrompt' ||
      action === 'choose' ||
      action === 'approvePrompt' ||
      action === 'rejectPrompt' ||
      action === 'finish' ||
      action === 'pass'
    ) {
      if (!active || roundId !== active.id)
        return fail('That round is over.', 409)
    }
    if (
      action === 'start' &&
      privateSetup(room.settings) &&
      room.seats.some((p) => p.connection && !p.preferences)
    )
      return fail('Waiting for players to finish their details.', 409)
    if (action === 'preferences' || action === 'declinePair' || action === 'optOut') {
      if (!privateSetup(room.settings) || !me.connection) return fail('Private setup is closed.', 409)
      if (action === 'optOut') {
        withdraw(room.seats, me)
        if (turn && (turn.asker === me.id || turn.selected === me.id)) {
          turn.suggestion = undefined
          if (turn.phase === 'prompt' || turn.phase === 'review')
            playerAction(turn, 'pass', undefined, now)
        }
      } else {
        if (turn || match) return fail('You can switch to friendly during play.', 409)
        const problem =
          action === 'preferences'
            ? setPreferences(room.seats, me, value)
            : decline(room.seats, me, value)
        if (problem) return fail(problem, 400)
      }
    } else if (personalAction) {
      if (!truths || !me.connection) return fail('Join an active game first.', 409)
      const problem = truthsAction(truths, me.id, action, value, now)
      if (problem) return fail(problem, 409)
    } else if (reviewing) {
      if (!grid) return fail('No active word board.', 409)
      const online = room.seats.filter((s) => s.connection).map((s) => s.id)
      const problem = reviewAction(grid, me.id, action, value, online, now)
      if (problem) return fail(problem, 409)
    } else if (action === 'place') {
      if (!grid || grid.players[grid.current]?.id !== me.id || !me.connection)
        return fail('Wait for your turn.', 403)
      if (room.seats.filter((s) => s.connection && grid.players.some((p) => p.id === s.id)).length < 2)
        return fail('Waiting for another player to reconnect.', 409)
      const problem = placeLetter(grid, me.id, value, room.seats)
      if (problem) return fail(problem, 409)
    } else if (cardAction) {
      if (!cards) return fail('No active card round.', 409)
      const problem = cardCommand(cards, this.queue, me.id, me.id === room.host, action, value, now)
      if (problem) return fail(problem, 409)
    } else if (
      turn &&
      (action === 'choose' ||
        action === 'finish' ||
        action === 'pass' ||
        action === 'approvePrompt' ||
        action === 'rejectPrompt')
    ) {
      if (me.id !== turn.selected) return fail('Only the selected player can do that.', 403)
      const problem = playerAction(turn, action, value, now)
      if (problem) return fail(problem, 409)
    } else if (turn && (action === 'suggest' || action === 'sendPrompt')) {
      if (me.id !== turn.asker) return fail('Only the asker can do that.', 403)
      if (
        room.settings?.advanced &&
        (!me.connection || !room.seats.some((p) => p.id === turn.selected && p.connection))
      )
        return fail('Wait for both players to reconnect.', 409)
      const problem =
        action === 'suggest'
          ? suggest(turn, room.settings ?? defaults, (room.bags ??= {}), room.seats)
          : sendPrompt(turn, value, room.settings?.advanced)
      if (problem) return fail(problem, 409)
    } else if (action === 'leave') {
      room.seats = room.seats.filter((s) => s !== me)
    } else if (action === 'vote' && match) {
      if (room.game === mostLikely && value !== null && !room.seats.some((s) => s.id === value))
        return fail('That player has left. Pick someone else.', 409)
      const problem = vote(match, me.id, value, now)
      if (problem) return fail(problem, 409)
    } else if (action === 'ready' && typeof value === 'boolean') {
      me.ready = value
    } else {
      if (room.host !== me.id) return fail('Only the host can do that.', 403)
      if (action === 'end') {
        if (cards) this.queue.clear()
        room.grid = undefined
        room.truths = undefined
        room.guessSeconds = undefined
        room.gridSize = undefined
        room.cards = undefined
        room.match = undefined
        room.turn = undefined
        room.settings = undefined
        room.game = null
        room.mode = undefined
      } else if (room.game === twoTruths && action === 'guessSeconds') {
        if (typeof value !== 'number' || !guessOptions.includes(value))
          return fail('Choose 30 seconds, 1 minute or 2 minutes.')
        if (room.guessSeconds !== value) {
          room.guessSeconds = value
          room.seats.forEach((s) => (s.ready = false))
        }
      } else if (truths && action === 'next') {
        const problem = nextTruths(truths, now)
        if (problem) return fail(problem, 409)
      } else if (room.game === twoTruths && (action === 'start' || action === 'replay')) {
        if (action === 'replay' && truths?.phase !== 'done') return fail('Finish this game first.', 409)
        const players = room.seats.filter((s) => s.connection).map((s) => s.id)
        if (players.length < 2) return fail('Two connected players are needed.')
        room.truths = beginTruths(players, now, room.guessSeconds)
        room.interrupted = false
        room.seats.forEach((s) => (s.ready = false))
      } else if (room.game === wordGrid && action === 'gridSize') {
        if (typeof value !== 'number' || !gridSizes.includes(value)) return fail('Choose a board size.')
        room.gridSize = value
        room.seats.forEach((s) => (s.ready = false))
      } else if (room.game === wordGrid && (action === 'start' || action === 'replay')) {
        if (action === 'replay' && grid?.current !== -1) return fail('Finish this board first.', 409)
        if (grid?.reviews?.length) return fail('Finish voting first.', 409)
        const connected = room.seats.filter((s) => s.connection)
        if (connected.length < 2) return fail('Two connected players are needed.')
        room.grid = beginGrid(connected, room.gridSize ?? defaultGridSize)
        room.interrupted = false
        room.seats.forEach((s) => (s.ready = false))
      } else if (
        cardGame(room.game) &&
        (action === 'start' || action === 'next' || action === 'replay')
      ) {
        if (
          action !== 'start' &&
          (!cards || cards.phase !== 'done' || (action === 'replay') !== (cards.number === cards.rounds))
        )
          return fail('Finish the current round first.', 409)
        const rounds = cards?.rounds ?? value
        if (typeof rounds !== 'number' || !roundOptions.includes(rounds))
          return fail('Choose 3, 5 or 10 rounds.')
        if (room.seats.filter((s) => s.connection).length < 3)
          return fail('Three connected players are needed.')
        this.queue.clear()
        room.cards = beginCards(
          room.game,
          room.seats,
          rounds,
          now,
          action === 'next' ? cards : undefined,
        )
        room.interrupted = false
        room.seats.forEach((s) => (s.ready = false))
      } else if (
        action === 'settings' &&
        (playable(room.game) || room.game === truth || cardGame(room.game))
      ) {
        if (!value || typeof value !== 'object') return fail('Check your settings.')
        const { genre, level, place, advanced, custom } = value as Settings
        if (
          !genres.includes(genre) ||
          (advanced !== undefined && (typeof advanced !== 'boolean' || cardGame(room.game))) ||
          (custom !== undefined && (typeof custom !== 'boolean' || cardGame(room.game))) ||
          !levels.includes(level) ||
          (place !== undefined && (room.game !== truth || !['call', 'together'].includes(place)))
        )
          return fail('Invalid game settings.')
        room.settings = {
          genre,
          level,
          place,
          advanced: advanced || undefined,
          custom: (advanced && genre === 'Spicy' && custom) || undefined,
        }
        room.seats.forEach((s) => (s.ready = false))
      } else if (room.game === truth && (action === 'start' || action === 'replay')) {
        if (!room.settings?.place) return fail('Choose sitting together or on a call.')
        if (action === 'replay' && (!turn || turn.phase !== 'done' || turn.number !== turn.rounds))
          return fail('Finish this game first.', 409)
        const rounds = turn?.rounds ?? value
        if (typeof rounds !== 'number' || !roundOptions.includes(rounds))
          return fail('Choose 3, 5 or 10 turns.')
        if (room.seats.filter((s) => s.connection).length < 2) return fail('Two players are needed.')
        room.turn = createTurn(room.seats, rounds, turn)
        room.interrupted = false
        room.seats.forEach((s) => (s.ready = false))
      } else if (turn && action === 'spin') {
        if (turn.phase !== 'ready') return fail('The bottle spins automatically after each turn.', 409)
        const error = spin(turn, room.seats, now, room.settings)
        if (error) return fail(error, 409)
      } else if (
        action === 'next' &&
        match &&
        match.phase === 'reveal' &&
        match.history.length === match.rounds
      ) {
        match.phase = 'recap'
      } else if (action === 'start' || action === 'next' || action === 'replay') {
        if (
          !playable(room.game) ||
          (action === 'next' && match?.phase !== 'reveal') ||
          (action === 'replay' && match?.phase !== 'recap')
        )
          return fail('This action is unavailable.', 409)
        const rounds = match?.rounds ?? value
        if (typeof rounds !== 'number' || !roundOptions.includes(rounds))
          return fail('Choose 3, 5 or 10 rounds.')
        const minimum = games[room.game].min
        if (room.seats.filter((s) => s.connection).length < minimum)
          return fail('You need ' + minimum + ' connected players.')
        room.bags ??= {}
        const settings = room.settings ?? defaults
        room.match = begin(
          room.game,
          room.mode ?? (room.game === rather ? 'classic' : 'anonymous'),
          settings,
          room.seats,
          rounds,
          (room.bags[
            [room.game, settings.genre, settings.level].join(':') +
              (settings.advanced ? ':advanced' : '')
          ] ??= []),
          action === 'next' ? match?.history : [],
        )
        room.interrupted = false
        room.seats.forEach((s) => (s.ready = false))
      } else if (
        action === 'mode' &&
        playable(room.game) &&
        (value === 'anonymous' || value === 'classic')
      ) {
        room.mode = value
        room.seats.forEach((s) => (s.ready = false))
      } else if (action === 'lock' || action === 'unlock') room.locked = action === 'lock'
      else if (
        action === 'select' &&
        (value === null || (typeof value === 'number' && liveGame(value)))
      ) {
        room.game = value
        room.gridSize = value === wordGrid ? defaultGridSize : undefined
        room.guessSeconds = value === twoTruths ? defaultGuessSeconds : undefined
        room.settings = { ...defaults }
        room.mode = playable(value) ? (value === rather ? 'classic' : 'anonymous') : undefined
        room.interrupted = false
        room.seats.forEach((s) => (s.ready = false))
      } else if (action === 'remove' || action === 'transfer') {
        const target = room.seats.find((s) => s.id === value)
        if (!target || target === me) return fail('Choose another player.')
        if (action === 'remove') room.seats = room.seats.filter((s) => s !== target)
        else if (target.connection) room.host = target.id
        else return fail('That player is offline.')
      } else return fail('Unknown action.')
    }
    room.expires = now + life
    this.save(room, action === 'submitCard' && cards ? { player: me.id, round: cards.id } : undefined)
    return json({ ok: true }, 200, action === 'leave' ? cookie('') : undefined)
  }
  async webSocketMessage(ws: WebSocket) {
    ws.close(1008, 'Unexpected message')
  }
  async webSocketClose(ws: WebSocket) {
    const room = this.state
    const seat = room?.seats.find((s) => s.connection === ws.deserializeAttachment().connection)
    if (seat && room) {
      seat.away = Date.now()
      seat.connection = null
      this.save(room)
    }
    if (ws.readyState < 2) ws.close(1000)
  }
  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws)
  }
}
