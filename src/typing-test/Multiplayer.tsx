import type { Outfit, Profile } from './catalog'
import { api } from './Shop'
import { useEffect, useRef, useState } from 'react'
import { Arena } from './Arena'
import { Prompt, StatsPanel } from './Practice'
import { createRun, defaults, editRun, getStats, type Run } from './testEngine'
import { duelSeconds, type Entry, type Reply, type Request } from './protocol'
import './multiplayer.css'

function connect(request: Request, receive: (reply: Reply) => void) {
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/duel')
  ws.onopen = () => ws.send(JSON.stringify(request))
  ws.onmessage = event => receive(JSON.parse(event.data))
  ws.onclose = () => receive({ type: 'error', message: 'Connection lost. Check the server and try again.' })
  return ws
}

function disconnect(ws: WebSocket | null) {
  if (!ws) return
  ws.onclose = null
  ws.onmessage = null
  ws.close()
}

export function Multiplayer({ profile, refresh }: { profile: Profile | null; refresh: () => void }) {
  const [looks, setLooks] = useState<{ outfit: Outfit; rival: Outfit }>({ outfit: {}, rival: {} })
  const socket = useRef<WebSocket | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const [guest, setName] = useState('')
  const name = profile?.name || guest
  const [code, setCode] = useState('')
  const [waiting, setWaiting] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [opponent, setOpponent] = useState('')
  const [run, setRun] = useState<Run | null>(null)
  const [now, setNow] = useState(0)
  const [focused, setFocused] = useState(false)
  const start = run?.startedAt
  const done = run?.finishedAt != null
  const remaining = (start ?? 0) - now
  const playing = !!run && remaining <= 0 && remaining > -duelSeconds * 1000 && !done

  useEffect(() => () => disconnect(socket.current), [])
  useEffect(() => {
    if (!start || done) return
    const timer = setInterval(() => setNow(performance.now()), 50)
    return () => clearInterval(timer)
  }, [start, done])
  useEffect(() => {
    if (playing) input.current?.focus({ preventScroll: true })
  }, [playing])

  function leave(reason = '') {
    disconnect(socket.current)
    socket.current = null
    setMessage(reason)
    setBusy(false)
    setWaiting('')
    setRun(null)
  }

  function enter(type: 'create' | 'join' | 'random') {
    setMessage('')
    setBusy(true)
    socket.current = connect({ type, name: name.trim(), code: code.trim().toUpperCase() }, reply => {
      if (reply.type === 'error') leave(reply.message)
      if (reply.type === 'waiting') setWaiting(reply.code)
      if (reply.type === 'start') {
        const time = performance.now()
        setLooks({ outfit: reply.outfit, rival: reply.rival })
        setOpponent(reply.opponent)
        setNow(time)
        setRun({ ...createRun({ ...defaults, duration: duelSeconds }), online: true,
          words: reply.words, startedAt: time + reply.delay })
      }
      if (reply.type === 'score') {
        if (reply.finished) { disconnect(socket.current); refresh() }
        setRun(current => current && ({
          ...current,
          fight: { ...current.fight, playerHits: reply.hits, aiHits: reply.taken },
          finishedAt: reply.finished ? current.startedAt! + reply.elapsed : null,
        }))
      }
    })
  }

  function edit(value: string, time: number) {
    if (!run || !playing || time >= run.startedAt! + duelSeconds * 1000) return
    const next = editRun(run, value, time)
    for (let index = run.index; index < next.index; index++) {
      const msg: Request = { type: 'word', index, word: next.submitted[index] }
      socket.current?.send(JSON.stringify(msg))
    }
    setRun(current => current && current.finishedAt === null ? { ...next, fight: current.fight } : current)
    setNow(time)
  }

  if (!run) return (
    <section className="secondary-page">
      <h1>Multiplayer<span className="brand-period">.</span></h1>
      <p>Same words, same clock. Land 10 punches first or lead when the 60 seconds are up.</p>
      <div className="card lobby">
        {waiting === 'searching' ? <>
          <h2>Finding a match…</h2>
          <p role="status">Waiting for another player on this server. The countdown starts automatically.</p>
        </> : waiting ? <>
          <h2>Share this room code</h2>
          <strong className="room-code">{waiting}</strong>
          <p role="status">Waiting for your opponent… The countdown starts when they join.</p>
        </> : <>
          <label>Display name<input value={name} placeholder="Your name" maxLength={16}
            disabled={busy || !!profile} onChange={e => setName(e.target.value)} /></label>
          <p>Winning matches show both names and the score on the shared leaderboard.</p>
          <button className="restart-button primary" disabled={busy || !name.trim()} onClick={() => enter('random')}>Find random match</button>
          <button className="restart-button" disabled={busy || !name.trim()} onClick={() => enter('create')}>Create room</button>
          <form onSubmit={e => { e.preventDefault(); enter('join') }}>
            <label>Room code<input placeholder="6 characters" value={code} maxLength={6}
              disabled={busy} onChange={e => setCode(e.target.value.toUpperCase())} /></label>
            <button className="restart-button" disabled={busy || !name.trim() || code.length !== 6}>Join room</button>
          </form>
        </>}
        {busy && <button className="restart-button" onClick={() => leave()}>Cancel</button>}
        {message && <p role="alert">{message}</p>}
      </div>
    </section>
  )
  const stats = getStats(run, now)
  const { playerHits, aiHits } = run.fight
  return (
    <>
      <Arena {...looks} key={run.id} fight={run.fight} wpm={stats.wpm} finished={done} opponent={opponent} />
      <div className="section-heading">
        <h2>Multiplayer</h2>
        <button className="restart-button" onClick={() => leave()}>{done ? 'Play again' : 'Leave match'}</button>
      </div>
      <div className="test-grid">
        <div className="card test-card duel-card">
          {done ? <div className="empty-state" role="status">
            <h2>{playerHits === aiHits ? 'Draw' : playerHits > aiHits ? 'Congratulations, you won!' : opponent + ' wins'}</h2>
            <strong>{playerHits} – {aiHits}</strong>
            <p>{(stats.elapsed / 1000).toFixed(2)} seconds</p>
          </div> : playing ? <Prompt run={run} input={input} clock={Math.floor(stats.elapsed / 1000)}
            focused={focused} setFocused={setFocused} onEdit={edit} /> :
            <h2 className="empty-state" role="status">{remaining > 0 ? 'Starting in ' + Math.ceil(remaining / 1000) : 'Time’s up'}</h2>}
        </div>
        <StatsPanel run={run} stats={stats} />
      </div>
    </>
  )
}

export function Leaderboard({ history }: { history: { id: string; wpm: number; accuracy: number; label: string }[] }) {
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('matches')
  const solo = tab === 'solo'
  const [ranks, setRanks] = useState<Pick<Profile, 'name' | 'wins' | 'losses' | 'draws'>[]>([])
  useEffect(() => {
    if (solo) return
    setError('')
    if (tab === 'players') {
      api<typeof ranks>('rankings').then(setRanks).catch(() => setError('Rankings unavailable.'))
      return
    }
    const ws = connect({ type: 'board' }, reply => {
      if (reply.type === 'board') setEntries(reply.entries)
      if (reply.type === 'error') setError(reply.message)
      disconnect(ws)
    })
    return () => disconnect(ws)
  }, [tab])
  const local = [...history].sort((a, b) => b.wpm - a.wpm || b.accuracy - a.accuracy)
  return (
    <section className="secondary-page">
      <h1>Leaderboard<span className="brand-period">.</span></h1>
      <div className="segments board-tabs">
        <button aria-pressed={tab === 'matches'} onClick={() => setTab('matches')}>Matches</button>
        <button aria-pressed={tab === 'players'} onClick={() => setTab('players')}>Players</button>
        <button aria-pressed={solo} onClick={() => setTab('solo')}>Solo</button>
      </div>
      <p>{tab === 'players' ? 'Registered players ranked by multiplayer wins.' : solo ? 'Your last 50 tests, ranked by WPM.' : 'Top 50 wins on this server, ranked by hits, then fastest finish and fewest hits taken.'}</p>
      <div className="card history-table">
        {tab === 'players' ? ranks.length ? <table>
          <thead><tr><th>Rank</th><th>Player</th><th>Wins</th><th>Losses</th><th>Draws</th></tr></thead>
          <tbody>{ranks.map((r, i) => <tr key={r.name}><td>{i + 1}</td><td>{r.name}</td><td>{r.wins}</td><td>{r.losses}</td><td>{r.draws}</td></tr>)}</tbody>
        </table> : <p className="empty-state">{error || 'No ranked players yet.'}</p>
        : solo ? local.length ? <table>
          <thead><tr><th>Rank</th><th>Test</th><th>WPM</th><th>Accuracy</th></tr></thead>
          <tbody>{local.map((e, i) => <tr key={e.id}><td>{i + 1}</td><td>{e.label}</td><td>{e.wpm}</td><td>{e.accuracy}%</td></tr>)}</tbody>
        </table> : <p className="empty-state">No solo tests yet.</p>
          : error || !entries?.length ? <p className="empty-state">{error || (entries ? 'No multiplayer wins yet.' : 'Loading…')}</p>
          : <table>
            <thead><tr><th>Rank</th><th>Winner</th><th>Opponent</th><th>Hits</th><th>Time</th></tr></thead>
            <tbody>{entries.map((e, i) => <tr key={i}><td>{i + 1}</td><td>{e.name}</td><td>{e.opponent}</td><td>{e.hits} – {e.taken}</td><td>{(e.elapsed / 1000).toFixed(2)}s</td></tr>)}</tbody>
          </table>}
      </div>
    </section>
  )
}
