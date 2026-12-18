import { sameOrigin } from './api.ts'
import type { Accounts } from './accounts.ts'
import type { Outfit } from '../src/typing-test/catalog.ts'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { ViteDevServer } from 'vite'
import { WebSocket, WebSocketServer } from 'ws'
import { defaults, makeWords } from '../src/typing-test/testEngine.ts'
import { koHits } from '../src/typing-test/fight.ts'
import { duelSeconds, type Entry, type Request, type Reply } from '../src/typing-test/protocol.ts'

type Player = { uid?: number; outfit: Outfit; socket: WebSocket; name: string; index: number; hits: number }
type Room = { random: boolean; code: string; players: Player[]; words: string[]; start: number; timer?: NodeJS.Timeout }
const limit = duelSeconds * 1000

function send(socket: WebSocket, message: Reply) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
}

export function attachDuels(http: NonNullable<ViteDevServer['httpServer']>, store?: Accounts) {
  const rooms = new Map<string, Room>()
  const file = process.env.TYPEFIGHTER_BOARD || join(homedir(), '.typefighter-leaderboard.json')
  const board: Entry[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 })

  function end(room: Room, reason?: string) {
    clearTimeout(room.timer)
    rooms.delete(room.code)
    for (const { socket } of room.players) {
      if (reason) send(socket, { type: 'error', message: reason })
      socket.close()
    }
  }

  function score(room: Room, elapsed: number) {
    const [a, b] = room.players
    const finished = Math.max(a.hits, b.hits) >= koHits || elapsed >= limit
    if (finished) store?.record(room.players)
    if (finished && a.hits !== b.hits) {
      const [winner, loser] = a.hits > b.hits ? [a, b] : [b, a]
      board.push({ name: winner.name, opponent: loser.name, hits: winner.hits, taken: loser.hits, elapsed })
      board.sort((x, y) => y.hits - x.hits || x.elapsed - y.elapsed || x.taken - y.taken)
      board.splice(50)
      try {
        writeFileSync(file + '.tmp', JSON.stringify(board))
        renameSync(file + '.tmp', file)
      } catch (error) {
        console.error('Could not save leaderboard', error)
      }
    }
    for (const player of room.players) {
      send(player.socket, { type: 'score', hits: player.hits, taken: player === a ? b.hits : a.hits, elapsed, finished })
    }
    if (finished) end(room)
  }

  http.on('upgrade', (req, socket, head) => {
    if (req.url !== '/duel') return
    if (!sameOrigin(req)) {
      socket.destroy()
      return
    }
    sockets.handleUpgrade(req, socket, head, ws => sockets.emit('connection', ws, req))
  })
  sockets.on('connection', (socket, req) => {
    const account = store?.identify(req.headers.cookie)
    let room: Room | undefined
    const player: Player = { uid: account?.id, outfit: JSON.parse(account?.outfit || '{}'), socket, name: '', index: 0, hits: 0 }
    const idle = setTimeout(() => socket.close(), 15000)
    const fail = (message: string) => {
      send(socket, { type: 'error', message })
      socket.close()
    }
    socket.on('error', () => socket.terminate())
    socket.on('close', () => {
      clearTimeout(idle)
      if (room && rooms.get(room.code) === room) end(room, 'Your opponent left. The match was cancelled.')
    })
    socket.on('message', data => {
      let msg: Request
      try { msg = JSON.parse(data.toString()) } catch { return fail('Invalid message.') }
      if (!msg || socket.readyState !== WebSocket.OPEN) return
      if (room) {
        if (rooms.get(room.code) !== room || room.players.length !== 2 || msg.type !== 'word') return
        const elapsed = Date.now() - room.start
        if (elapsed >= limit) return score(room, limit)
        if (elapsed < 0 || msg.index !== player.index || player.index >= room.words.length ||
            typeof msg.word !== 'string' || !msg.word || msg.word.length > 32) return fail('Invalid submission.')
        if (msg.word === room.words[player.index++]) {
          player.hits++
          score(room, elapsed)
        }
        return
      }
      if (msg.type === 'board') {
        send(socket, { type: 'board', entries: board })
        return socket.close()
      }
      if (msg.type !== 'create' && msg.type !== 'join' && msg.type !== 'random') return fail('Invalid mode.')
      if (account) {
        player.name = account.name
        if ([...rooms.values()].some(r => r.players.some(p => p.uid === account.id)))
          return fail('You already have a match open.')
      } else {
        if (typeof msg.name !== 'string' || !/^[\p{L}\p{N}_ -]{1,16}$/u.test(msg.name.trim()))
          return fail('Use 1–16 letters, numbers, spaces, dashes or underscores.')
        player.name = msg.name.trim()
        if (store) player.name += ' (guest)'
      }
      clearTimeout(idle)
      const random = msg.type === 'random'
      const match = random
        ? [...rooms.values()].find(r => r.random && r.players.length === 1 && r.players[0].socket.readyState === WebSocket.OPEN)
        : rooms.get(msg.code)
      if (msg.type === 'create' || (random && !match)) {
        let code: string
        do { code = randomBytes(3).toString('hex').toUpperCase() } while (rooms.has(code))
        const waiting: Room = { random, code, players: [player], words: [], start: 0 }
        room = waiting
        rooms.set(code, room)
        waiting.timer = setTimeout(() => end(waiting, 'Room expired. Create a new room.'), 300000)
        send(socket, { type: 'waiting', code: random ? 'searching' : code })
        return
      }
      if (!match || match.random !== random || match.players.length !== 1) return fail('Room unavailable. Check the code and try again.')
      if (!random && player.name.toLowerCase() === match.players[0].name.toLowerCase()) return fail('Choose a different name from your opponent.')
      room = match
      clearTimeout(match.timer)
      match.players.push(player)
      match.words = makeWords(defaults, 100)
      match.start = Date.now() + 3000
      for (const p of match.players) {
        const rival = p === player ? match.players[0] : player
        send(p.socket, { type: 'start', words: match.words, opponent: rival.name,
          outfit: p.outfit, rival: rival.outfit, delay: match.start - Date.now() })
      }
      match.timer = setTimeout(() => score(match, limit), match.start + limit - Date.now())
    })
  })
  http.on('close', () => {
    for (const room of rooms.values()) end(room)
    for (const client of sockets.clients) client.terminate()
    sockets.close()
  })
}
