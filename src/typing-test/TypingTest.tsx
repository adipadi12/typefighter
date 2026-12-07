import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import {
  createRun, defaults, describeTest, durations, editRun, expire, getStats, modes, wordCounts,
  type Mode, type Run, type Settings, type Theme,
} from './testEngine'

type Page = 'test' | 'history' | 'settings'
type Result = ReturnType<typeof getStats> & { id: string; label: string; date: string }
const settingsKey = 'typefighter.settings.v1'
const historyKey = 'typefighter.history.v1'

function readStorage(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // The app remains usable when local storage is blocked.
  }
}

function loadSettings(): Settings {
  const saved = readStorage(settingsKey) as Partial<Settings> | null
  return {
    mode: saved?.mode && modes.includes(saved.mode) ? saved.mode : defaults.mode,
    duration: saved?.duration && durations.includes(saved.duration) ? saved.duration : defaults.duration,
    wordCount: saved?.wordCount && wordCounts.includes(saved.wordCount) ? saved.wordCount : defaults.wordCount,
    punctuation: saved?.punctuation === true,
    numbers: saved?.numbers === true,
    theme: saved?.theme === 'dark' ? 'dark' : 'light',
  }
}

function loadHistory(): Result[] {
  const saved = readStorage(historyKey)
  if (!Array.isArray(saved)) return []
  return saved.filter((entry): entry is Result =>
    entry && typeof entry.id === 'string' && typeof entry.label === 'string' &&
    typeof entry.date === 'string' && Number.isFinite(Date.parse(entry.date)) &&
    [entry.wpm, entry.raw, entry.accuracy, entry.elapsed, entry.errors].every(Number.isFinite),
  ).slice(0, 50)
}

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const modeIcons = { time: 'timer', words: 'words', quote: 'quote' } as const
const pages = [
  { id: 'test', label: 'Test', icon: 'keyboard' },
  { id: 'history', label: 'History', icon: 'history' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
] as const

function KeyboardArt() {
  return (
    <div className="keyboard-art" aria-hidden="true">
      <div className="art-spark art-spark-top"><Icon name="spark" size={19} /></div>
      <div className="art-spark art-spark-bottom"><Icon name="spark" size={13} /></div>
      <div className="keycap keycap-t">T</div>
      <div className="keycap keycap-y">Y</div>
      <div className="keycap keycap-p accent-key">P</div>
      <div className="keycap keycap-e">E</div>
      <div className="keycap keycap-enter"><Icon name="enter" size={25} /></div>
    </div>
  )
}

function Prompt({ run, input, clock, focused, setFocused, onEdit }: {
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

function StatsPanel({ run, stats }: { run: Run; stats: ReturnType<typeof getStats> }) {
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

export function TypingTest() {
  const [page, setPage] = useState<Page>('test')
  const [settings, setSettings] = useState(loadSettings)
  const [run, setRun] = useState(() => createRun(settings, true))
  const [history, setHistory] = useState(loadHistory)
  const [now, setNow] = useState(() => performance.now())
  const [focused, setFocused] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const resultHeading = useRef<HTMLHeadingElement>(null)
  const finished = run.finishedAt !== null
  const stats = getStats(run, now)
  const best = history.reduce((highest, result) => Math.max(highest, result.wpm), 0)

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme
    store(settingsKey, settings)
  }, [settings])

  useEffect(() => store(historyKey, history), [history])

  useEffect(() => {
    if (page === 'test' && !finished && window.matchMedia('(pointer: fine)').matches) {
      input.current?.focus({ preventScroll: true })
    }
  }, [page, finished, run.id])

  useEffect(() => {
    if (finished && page === 'test') resultHeading.current?.focus({ preventScroll: true })
  }, [finished, page])

  useEffect(() => {
    if (run.startedAt === null || finished) return
    const tick = () => {
      const time = performance.now()
      setNow(time)
      setRun(current => expire(current, time))
    }
    const timer = window.setInterval(tick, 100)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [run.startedAt, finished])

  useEffect(() => {
    if (run.finishedAt === null) return
    const result = {
      ...getStats(run, run.finishedAt),
      id: run.id,
      label: describeTest(run.settings),
      date: new Date().toISOString(),
    }
    setHistory(current => current.some(entry => entry.id === result.id)
      ? current
      : [result, ...current].slice(0, 50))
  }, [run])

  function reset(nextSettings = settings, focus = false) {
    const lastPassage = run.settings.mode === 'quote' ? run.words.join(' ') : ''
    setRun(createRun(nextSettings, false, lastPassage))
    if (focus) input.current?.focus({ preventScroll: true })
  }

  function updateSettings(changes: Partial<Settings>) {
    const next = { ...settings, ...changes }
    setSettings(next)
    reset(next)
  }

  function switchTheme(theme: Theme) {
    setSettings(current => ({ ...current, theme }))
  }

  function selectMode(mode: Mode) {
    if (mode !== settings.mode) updateSettings({ mode })
    else input.current?.focus({ preventScroll: true })
  }

  function edit(value: string, time: number) {
    setNow(time)
    setRun(current => editRun(current, value, time))
  }

  const controls = settings.mode === 'time' ? durations : wordCounts
  const selectedSize = settings.mode === 'time' ? settings.duration : settings.wordCount

  return (
    <div className="site">
      <header className="topbar">
        <div className="container header-content">
          <button className="brand" onClick={() => setPage('test')} aria-label="Typefighter home">
            <span className="brand-mark"><Icon name="keyboard" size={22} /></span>
            <span>typefighter<span className="brand-period">.</span></span>
          </button>
          <nav className="top-nav" aria-label="Main navigation">
            {pages.map(item => (
              <button key={item.id} className={page === item.id ? 'selected' : ''}
                aria-current={page === item.id ? 'page' : undefined} onClick={() => setPage(item.id)}>
                <Icon name={item.icon} size={17} /><span>{item.label}</span>
              </button>
            ))}
          </nav>
          <button className="icon-button theme-button" aria-label={`Switch to ${settings.theme === 'light' ? 'dark' : 'light'} theme`}
            onClick={() => switchTheme(settings.theme === 'light' ? 'dark' : 'light')}>
            <Icon name={settings.theme === 'light' ? 'moon' : 'sun'} size={19} />
          </button>
        </div>
      </header>

      <main className="container main-content">
        {page === 'test' ? (
          <>
            <section className="hero" aria-labelledby="hero-title">
              <div className="hero-copy">
                <div className="eyebrow"><span /> TYPING PRACTICE</div>
                <h1 id="hero-title">Find your<span className="hero-accent"> type.</span></h1>
                <p>Practice your typing, measure your speed, and build accuracy one word at a time.</p>
              </div>
              <KeyboardArt />
            </section>

            <section className="test-section" aria-labelledby="test-title">
              <div className="section-heading">
                <h2 id="test-title">Typing test</h2>
                {best > 0 && <span className="personal-best"><Icon name="trophy" size={16} /> Best {best} WPM</span>}
              </div>
              <div className="test-grid">
                <div className="card test-card">
                  <div className="test-controls">
                    <div className="segments" aria-label="Test mode" role="group">
                      {modes.map(mode => (
                        <button key={mode} aria-pressed={settings.mode === mode} onClick={() => selectMode(mode)}>
                          <Icon name={modeIcons[mode]} size={16} />
                          <span>{mode[0].toUpperCase() + mode.slice(1)}</span>
                        </button>
                      ))}
                    </div>
                    {settings.mode !== 'quote' && (
                      <div className="sizes" role="group" aria-label={settings.mode === 'time' ? 'Test duration' : 'Word count'}>
                        {controls.map(size => (
                          <button key={size} aria-pressed={selectedSize === size}
                            aria-label={`${size} ${settings.mode === 'time' ? 'seconds' : 'words'}`}
                            onClick={() => {
                              if (size === selectedSize) input.current?.focus({ preventScroll: true })
                              else updateSettings(settings.mode === 'time' ? { duration: size } : { wordCount: size })
                            }}>
                            {size}{settings.mode === 'time' && 's'}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {finished ? (
                    <section className="results" aria-labelledby="result-title">
                      <div className="result-title">
                        <h3 id="result-title" ref={resultHeading} tabIndex={-1}>Test complete</h3>
                        <span>{describeTest(run.settings)}</span>
                      </div>
                      <div className="result-grid">
                        <div><span>Words per minute</span><strong>{stats.wpm}</strong></div>
                        <div><span>Accuracy</span><strong>{stats.accuracy}%</strong></div>
                        <div><span>Raw WPM</span><strong>{stats.raw}</strong></div>
                        <div><span>Errors</span><strong>{stats.errors}</strong></div>
                      </div>
                    </section>
                  ) : (
                    <Prompt run={run} input={input} clock={Math.floor(stats.elapsed / 1000)}
                      focused={focused} setFocused={setFocused} onEdit={edit} />
                  )}

                  <div className="test-footer">
                    <button className="restart-button" onClick={() => reset(settings, true)}>
                      <Icon name="refresh" size={17} />{finished ? 'New test' : 'Restart test'}
                    </button>
                    <span className="shortcut"><kbd>Tab</kbd><span>+</span><kbd>Enter</kbd><span>to restart</span></span>
                  </div>
                </div>
                <StatsPanel run={run} stats={stats} />
              </div>
            </section>
          </>
        ) : page === 'history' ? (
          <section className="secondary-page" aria-labelledby="history-title">
            <h1 id="history-title">Test history<span className="brand-period">.</span></h1>
            <p>Review the tests you’ve completed on this device.</p>
            {history.length ? (
              <div className="card history-table">
                <table>
                  <thead><tr><th scope="col">Date</th><th scope="col">Test</th><th scope="col">WPM</th><th scope="col">Accuracy</th></tr></thead>
                  <tbody>{history.map(result => (
                    <tr key={result.id}>
                      <td>{new Date(result.date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</td>
                      <td>{result.label}</td><td>{result.wpm}</td><td>{result.accuracy}%</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : (
              <div className="card empty-state">
                <div className="empty-icon"><Icon name="history" size={25} /></div>
                <h2>No completed tests yet</h2>
                <button className="restart-button" onClick={() => setPage('test')}>Start a test</button>
              </div>
            )}
          </section>
        ) : (
          <section className="secondary-page" aria-labelledby="settings-title">
            <h1 id="settings-title">Settings<span className="brand-period">.</span></h1>
            <div className="card settings-card">
              <div className="setting-row">
                <div><h2>Appearance</h2><p>Choose your color theme.</p></div>
                <div className="segments" role="group" aria-label="Color theme">
                  {(['light', 'dark'] as const).map(theme => (
                    <button key={theme} aria-pressed={settings.theme === theme} onClick={() => switchTheme(theme)}>
                      <Icon name={theme === 'light' ? 'sun' : 'moon'} size={17} />
                      {theme === 'light' ? 'Light' : 'Dark'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="setting-row">
                <div><h2>Punctuation</h2><p>Add capitals and punctuation to timed and word tests.</p></div>
                <button className="switch" role="switch" aria-label="Punctuation" aria-checked={settings.punctuation}
                  onClick={() => updateSettings({ punctuation: !settings.punctuation })}><span /></button>
              </div>
              <div className="setting-row">
                <div><h2>Numbers</h2><p>Include numbers in timed and word tests.</p></div>
                <button className="switch" role="switch" aria-label="Numbers" aria-checked={settings.numbers}
                  onClick={() => updateSettings({ numbers: !settings.numbers })}><span /></button>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="container site-footer">
        <span className="footer-brand"><Icon name="keyboard" size={17} /> Typefighter</span>
        <span>Results saved on this device</span>
      </footer>
    </div>
  )
}
