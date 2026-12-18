import { useLayoutEffect, useRef } from 'react'
import { Icon } from './Icon'
import type { Run, getStats } from './testEngine'

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
export function Prompt({ run, input, clock, focused, setFocused, onEdit }: {
  run: Run
  input: React.RefObject<HTMLTextAreaElement | null>
  clock: number
  focused: boolean
  setFocused: (focused: boolean) => void
  onEdit: (value: string, now: number) => void
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const activeWord = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const element = viewport.current
    if (!element) return

    const align = () => {
      const word = activeWord.current
      if (word) element.scrollTop = Math.max(0, word.offsetTop - word.offsetHeight)
    }
    align()
    const observer = new ResizeObserver(align)
    observer.observe(element)
    return () => observer.disconnect()
  }, [run.id, run.index, run.draft.length])

  const timed = run.settings.mode === 'time'
  const seconds = Math.max(0, run.settings.duration - clock)
  const upcoming = run.words.slice(run.index, run.index + 3).join(' ')

  return (
    <>
      <div className="prompt-meta">
        <span className="language"><Icon name="globe" size={15} /> English</span>
        <span className="test-count">
          {timed ? `${seconds}s` : `${Math.min(run.index + 1, run.words.length)} / ${run.words.length}`}
        </span>
      </div>
      <div className="typing-surface" onClick={() => input.current?.focus({ preventScroll: true })}>
        <div className="word-viewport" ref={viewport} aria-hidden="true">
          <div className="word-flow">
            {run.words.slice(0, run.index + 46).map((word, index) => {
              const active = index === run.index
              const typed = active ? run.draft : run.submitted[index] ?? ''
              const visibleLetters = word + typed.slice(word.length)
              return (
                <span key={index} className={`word${index < run.index && typed !== word ? ' missed-word' : ''}`}
                  ref={active ? activeWord : undefined}>
                  {[...visibleLetters].map((letter, position) => {
                    const entered = typed[position]
                    const status = entered === undefined ? '' : entered === word[position] ? ' correct' : ' incorrect'
                    const caret = active && position === typed.length
                    return (
                      <span className={`letter${status}`} key={position}>
                        {caret && <span className="caret" />}{letter}
                      </span>
                    )
                  })}
                  {active && typed.length === visibleLetters.length && <span className="caret end-caret" />}
                </span>
              )
            })}
          </div>
        </div>
        <span className="sr-only" id="prompt-description">Type the displayed text. Next words: {upcoming}</span>
        <textarea ref={input} className="typing-input" aria-label="Typing input" aria-describedby="prompt-description"
          value={run.draft} rows={1} autoCapitalize="off" autoCorrect="off" spellCheck={false} autoComplete="off"
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          onPaste={event => event.preventDefault()} onDrop={event => event.preventDefault()}
          onSelect={event => {
            const field = event.currentTarget
            if (field.selectionStart === field.selectionEnd && field.selectionEnd !== field.value.length) {
              field.setSelectionRange(field.value.length, field.value.length)
            }
          }}
          onChange={event => onEdit(event.currentTarget.value.replace(/[\r\n\t]/g, ''), performance.now())}
          onKeyDown={event => {
            if (event.key === 'Enter') event.preventDefault()
          }}
        />
      </div>
      <div className="typing-hint">
        <Icon name="keyboard" size={15} />
        {focused ? run.startedAt === null ? 'Start typing to begin' : 'Press Space between words' : 'Click or tap the words to focus'}
      </div>
    </>
  )
}

export function StatsPanel({ run, stats }: { run: Run; stats: ReturnType<typeof getStats> }) {
  const active = run.startedAt !== null
  const timed = run.settings.mode === 'time'
  const seconds = timed
    ? Math.max(0, run.settings.duration - Math.floor(stats.elapsed / 1000))
    : Math.floor(stats.elapsed / 1000)
  const progress = timed
    ? Math.min(1, stats.elapsed / (run.settings.duration * 1000))
    : run.finishedAt !== null ? 1 : run.index / run.words.length
  const items = [
    { icon: 'speed', label: 'Typing speed', value: active ? stats.wpm : '—', unit: 'WPM' },
    { icon: 'target', label: 'Accuracy', value: active ? stats.accuracy : '—', unit: '%' },
    { icon: 'timer', label: timed ? 'Time left' : 'Time elapsed', value: formatTime(seconds), unit: '' },
  ] as const

  return (
    <aside className="card stats-card" aria-label="Live stats">
      <div className="stats-header">
        <h3>Live stats</h3>
        <span className={`status${active && run.finishedAt === null ? ' running' : ''}`}>
          <span />{run.finishedAt !== null ? 'Done' : active ? 'Live' : 'Ready'}
        </span>
      </div>
      <div className="stats-list">
        {items.map(item => (
          <div className="stat" key={item.icon}>
            <div className="stat-label"><Icon name={item.icon} size={16} />{item.label}</div>
            <div className="stat-value">{item.value}{item.unit && <small>{item.unit}</small>}</div>
          </div>
        ))}
      </div>
      <div className="progress-track" role="progressbar" aria-label="Test progress" aria-valuenow={Math.round(progress * 100)}>
        <div style={{ width: `${progress * 100}%` }} />
      </div>
    </aside>
  )
}

