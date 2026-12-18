import type { Outfit } from './catalog'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRing } from './boxing'
import { health, koHits, type Fight } from './fight'
import './arena.css'

function Meter({ name, hp, hits }: { name: string; hp: number; hits: number }) {
  return (
    <div className="fighter-meter">
      <div className="fighter-name"><strong>{name}</strong><span>{hp} HP</span></div>
      <div className="hp-track"><div style={{ width: hp + '%' }} /></div>
      <span className="hit-count">{hits} {hits === 1 ? 'hit' : 'hits'}</span>
    </div>
  )
}

type Props = { fight: Fight; wpm: number; finished: boolean; opponent?: string; outfit?: Outfit; rival?: Outfit }

export function Arena({ fight, wpm, finished, opponent = 'AI', outfit, rival }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef({ fight, wpm })
  const [score, setScore] = useState(fight)
  const [unsupported, setUnsupported] = useState(false)

  useLayoutEffect(() => {
    latest.current = { fight, wpm }
  }, [fight, wpm])

  useEffect(() => {
    const ring = createRing(canvas.current!, outfit, rival)
    if (!ring) {
      setUnsupported(true)
      return
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let shown = latest.current.fight
    let frame = 0
    let side = 0
    let hand = 1
    let start = 0
    let duration = 0
    let landed = false
    const draw = (now: number) => {
      const { fight, wpm } = latest.current
      // Drain each hit once, even when multiple submissions arrive between frames.
      if (!side && (shown.playerHits < fight.playerHits || shown.aiHits < fight.aiHits)) {
        // Play outstanding non-final blows before the decisive punch.
        const playerLast = fight.playerHits === koHits && shown.playerHits === koHits - 1
        side = shown.playerHits < fight.playerHits && (!playerLast || shown.aiHits === fight.aiHits) ? 1 : -1
        hand = (side === 1 ? shown.playerHits : shown.aiHits) % 2 ? 1 : -1
        const backlog = fight.playerHits + fight.aiHits - shown.playerHits - shown.aiHits
        duration = backlog > 1 ? 175 : side === 1 ? Math.max(210, 440 - wpm * 1.5) : 400
        start = now
        landed = false
      }
      const progress = side ? Math.min(1, (now - start) / duration) : 0
      const impact = progress >= .36 && !landed
      const ko = impact && (side === 1 ? shown.playerHits : shown.aiHits) === koHits - 1
      if (impact) {
        landed = true
        shown = { ...shown, playerHits: shown.playerHits + Number(side === 1), aiHits: shown.aiHits + Number(side === -1) }
        setScore(shown)
      }
      ring.draw(now / 1000, side, hand, progress, impact, ko, reduced.matches, shown.playerHits === koHits ? 1 : shown.aiHits === koHits ? -1 : 0)
      if (progress === 1) side = 0
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      ring.dispose()
    }
  }, [outfit?.suit, outfit?.gloves, outfit?.headgear, rival?.suit, rival?.gloves, rival?.headgear])

  const { playerHits, aiHits } = unsupported ? fight : score
  const done = finished && playerHits === fight.playerHits && aiHits === fight.aiHits
  const knockout = Math.max(playerHits, aiHits) >= koHits
  const won = done && playerHits > aiHits
  return (
    <section className="arena" aria-label="Typing fight">
      <h1 className="sr-only">Typefighter</h1>
      <div className="ring-lights" />
      <div className="ropes"><i /><i /><i /></div>
      <div className="mat" />
      <canvas ref={canvas} aria-label="You in red against the AI in blue" />
      <div className="fight-hud">
        <Meter name="You" hp={health(aiHits)} hits={playerHits} />
        <b>{knockout ? 'KO!' : 'VS'}</b>
        <Meter name={opponent} hp={health(playerHits)} hits={aiHits} />
      </div>
      {unsupported && <span className="no-webgl">Enable WebGL 2 for 3D fighters</span>}
      {won && <div className="confetti" aria-hidden="true">
        {Array.from({ length: 86 }, (_, i) => <i key={i} style={{
          left: (i * 37 % 101) + '%', background: ['#ff694d', '#ffd55e', '#42caff', '#a8f5ba', '#eee'][i % 5],
          animationDelay: (i % 13) * .085 + 's', animationDuration: 1.6 + (i % 7) * .19 + 's',
        }} />)}
      </div>}
      <div className="fight-caption" role="status">
        {done ? playerHits === aiHits ? 'Draw' : won ? 'Congratulations, you won!' : opponent + ' wins' : 'Each correct word lands a punch'}
      </div>
    </section>
  )
}
