import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { WebSocket } from 'ws'
import { attachDuels } from '../server/duels.ts'
import { createRun, defaults, editRun, expire } from '../src/typing-test/testEngine.ts'
import { health } from '../src/typing-test/fight.ts'

test('a knockout stops input even in the middle of a batch', () => {
  const run = createRun(defaults, true)
  const result = editRun(run, run.words.slice(0, 12).join(' ') + ' ', 800)
  assert.equal(result.index, 10)
  assert.equal(result.finishedAt, 800)
  assert.equal(health(result.fight.playerHits), 0)
  assert.equal(editRun(result, 'another ', 1000), result)
  assert.equal(expire(result, 60000), result)
})

test('a late timer stops exactly at the AI knockout and respects shorter deadlines', () => {
  const run = editRun(createRun(defaults, true), 'bad ', 100)
  const loss = expire(run, 90000)
  assert.equal(loss.fight.playerHits, 0)
  assert.equal(loss.fight.aiHits, 10)
  assert.equal(expire(run, loss.finishedAt - 1).fight.aiHits, 9)
  const short = editRun(createRun({ ...defaults, duration: 15 }, true), 'the', 100)
  const end = expire(short, 90000)
  assert.equal(end.finishedAt, 15100)
  assert.equal(end.fight.playerHits, 1)
  assert.ok(end.fight.aiHits < 10)
})

test('online typing never adds local damage or AI hits', () => {
  const run = { ...createRun(defaults, true), online: true, startedAt: 100 }
  const edited = editRun(run, 'the other ', 28000)
  assert.deepEqual(edited.submitted, ['the', 'other'])
  assert.equal(edited.fight, run.fight)
})

test('two clients share words, reversed scores and one saved win', { timeout: 8000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'tf-'))
  const file = join(dir, 'scores.json')
  process.env.TYPEFIGHTER_BOARD = file
  const http = createServer()
  attachDuels(http)
  const clients = []
  t.after(() => {
    for (const ws of clients) ws.terminate()
    http.close()
    rmSync(dir, { recursive: true, force: true })
  })
  http.listen(0, '127.0.0.1')
  await once(http, 'listening')
  const host = '127.0.0.1:' + http.address().port
  async function client() {
    const ws = new WebSocket('ws://' + host + '/duel', { origin: 'http://' + host })
    clients.push(ws)
    await once(ws, 'open')
    return {
      send: msg => ws.send(JSON.stringify(msg)),
      read: async () => JSON.parse((await once(ws, 'message'))[0].toString()),
    }
  }
  const a = await client()
  const b = await client()
  a.send({ type: 'create', name: 'Ada' })
  const { code } = await a.read()
  b.send({ type: 'join', name: 'Max', code })
  const [first, second] = await Promise.all([a.read(), b.read()])
  assert.deepEqual(first.words, second.words)
  assert.equal(first.opponent, 'Max')
  const now = Date.now()
  t.mock.method(Date, 'now', () => now + 12000)
  a.send({ type: 'word', index: 0, word: 'wrong!' })
  for (let index = 1; index <= 10; index++) {
    a.send({ type: 'word', index, word: first.words[index] })
    const [left, right] = await Promise.all([a.read(), b.read()])
    assert.equal(left.hits, index)
    assert.equal(right.taken, index)
    assert.equal(right.finished, index === 10)
  }
  const viewer = await client()
  viewer.send({ type: 'board' })
  const { entries } = await viewer.read()
  assert.equal(entries.length, 1)
  assert.equal(entries[0].name, 'Ada')
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), entries)
})
