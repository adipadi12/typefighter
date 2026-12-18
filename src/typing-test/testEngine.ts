import { advanceFight, koHits, newFight, submitWord, type Fight } from './fight.ts'

export const modes = ['time', 'words', 'quote'] as const
export type Mode = typeof modes[number]
export type Theme = 'light' | 'dark'

export const durations = [15, 30, 60, 120]
export const wordCounts = [10, 25, 50, 100]

export interface Settings {
  mode: Mode
  duration: number
  wordCount: number
  punctuation: boolean
  numbers: boolean
  theme: Theme
}

export const defaults: Settings = {
  mode: 'time',
  duration: 30,
  wordCount: 25,
  punctuation: false,
  numbers: false,
  theme: 'light',
}

const opening = 'the other world would know people about these things you could still never think where there right before little should after through place write while around first change long follow another home small turn keep point between because again'
const vocabulary = `
  above across act add almost along always answer appear ask away back base begin best better big
  both bring build call care carry cause close come common consider country cover course day deep
  develop different does done down draw during early earth end enough even every example eye face
  fact fall family far fast feel few find fine fire follow form found free friend from full get
  give good great group grow hand hard have head hear help here high hold house idea important
  into just kind land large last late learn leave left less let life light line live look made
  main make man many mark mean me meet might mind more most move much must name near need new
  next night number off often old once one only open order our out over own page part pass
  past path pay plan play power present problem public put question read real rest return room
  run same school see seem set show side since sound stand start state step stop story study such
  system take tell than that their them then thing this those thought time together too tree try
  under until upon use very view want was way well went were what when which who why will with
  without word work year yet young
`.trim().split(/\s+/)
const wordBank = [...new Set([...opening.split(' '), ...vocabulary])]

const passages = [
  'There was a quiet road beyond the last house in town. In the early morning, it belonged to the birds and anyone willing to wake before the sun.',
  'A good question can make a familiar room feel like a different place. You begin to notice the light on the walls and wonder how long it has been there.',
  'The rain stopped just as the train pulled away. Puddles on the platform caught the last of the afternoon light, and for a moment, the whole station seemed to shine.',
  'I kept the smallest notebook on my desk. Its pages filled with lists, fragments of dreams, and the names of places I hoped to visit someday.',
  'The garden looked different in winter. With the leaves gone, each branch stood out against the sky, and the old stone wall seemed taller than it had in summer.',
]

const pick = <T,>(choices: readonly T[]) => choices[Math.floor(Math.random() * choices.length)]

export function makeWords(settings: Settings, length: number, first = false, previous = '') {
  const words = first ? opening.split(' ').slice(0, length) : []
  const numberIndex = settings.numbers ? Math.floor(Math.random() * length) : -1
  let hasPunctuation = false
  while (words.length < length) {
    let word = settings.numbers && (words.length === numberIndex || Math.random() < 0.15)
      ? String(Math.floor(Math.random() * 990) + 10)
      : pick(wordBank)

    const last = words.at(-1) ?? previous
    if (word === last.toLowerCase().replace(/[,.?!]$/, '')) continue
    if (settings.punctuation) {
      if (!last || /[.!?]$/.test(last)) {
        word = word[0].toUpperCase() + word.slice(1)
      }
      if (words.length === length - 1 && !hasPunctuation) {
        word += '.'
      } else if (Math.random() < 0.2) {
        word += pick([',', ',', '.', '?', '!'])
        hasPunctuation = true
      }
    }
    words.push(word)
  }
  return words
}

export interface Run {
  online?: boolean
  fight: Fight
  settings: Settings
  words: string[]
  index: number
  draft: string
  submitted: string[]
  correctChars: number
  rawChars: number
  hits: number
  misses: number
  startedAt: number | null
  finishedAt: number | null
  id: string
}

export function createRun(settings: Settings, first = false, lastPassage = ''): Run {
  const useOpening = first && !settings.punctuation && !settings.numbers
  const words = settings.mode === 'quote'
    ? pick(passages.filter(passage => passage !== lastPassage)).split(' ')
    : makeWords(settings, settings.mode === 'time' ? 100 : settings.wordCount, useOpening)

  return {
    fight: newFight(), settings, words, index: 0, draft: '', submitted: [], correctChars: 0, rawChars: 0,
    hits: 0, misses: 0, startedAt: null, finishedAt: null,
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
  }
}

export function expire(run: Run, now: number): Run {
  if (run.online || run.startedAt === null || run.finishedAt !== null) return run
  const deadline = run.settings.mode === 'time' ? run.startedAt + run.settings.duration * 1000 : Infinity
  const elapsed = Math.min(now, deadline) - run.startedAt
  let fight = advanceFight(run.fight, elapsed)
  if (fight.aiHits >= koHits) return { ...run, fight, finishedAt: run.startedAt + fight.nextAttack }
  if (now >= deadline) {
    if (run.draft === run.words[run.index]) fight = submitWord(fight, true, elapsed)
    return { ...run, fight, finishedAt: deadline }
  }
  return fight === run.fight ? run : { ...run, fight }
}

export function editRun(previous: Run, value: string, now: number): Run {
  const run = expire(previous, now)
  if (run.finishedAt !== null || run.index >= run.words.length) return run
  if (run.draft.startsWith(value)) return { ...run, draft: value }
  if (!value.startsWith(run.draft)) return run

  const next = { ...run }
  let newWords: string[] | undefined
  for (const character of value.slice(run.draft.length)) {
    const target = next.words[next.index]
    if (character === ' ' && !next.draft) continue
    if (character !== ' ' && next.draft.length >= target.length + 12) continue

    next.startedAt ??= now
    const correct = character === ' ' ? next.draft === target : character === target[next.draft.length]
    if (correct) next.hits++
    else next.misses++

    if (character !== ' ') {
      next.draft += character
      if (next.settings.mode !== 'time' && next.index === next.words.length - 1 && next.draft === target) {
        next.fight = submitWord(next.fight, true, now - next.startedAt)
        next.finishedAt = now
        break
      }
    } else {
      if (!next.online) next.fight = submitWord(next.fight, correct, now - next.startedAt)
      newWords ??= [...next.submitted]
      newWords.push(next.draft)
      next.correctChars += correct ? target.length + 1 : 0
      next.rawChars += next.draft.length + 1
      next.draft = ''
      next.index++
      if (next.online && next.index === next.words.length) break
      if (next.fight.playerHits >= koHits || next.index === next.words.length) {
        next.finishedAt = now
        break
      }
    }

    if (!next.online && next.settings.mode === 'time' && next.index >= next.words.length - 35) {
      next.words = [...next.words, ...makeWords(next.settings, 100, false, next.words.at(-1))]
    }
  }
  next.submitted = newWords ?? next.submitted
  return next
}

export function getStats(run: Run, now: number) {
  const end = run.finishedAt ?? now
  const elapsed = run.startedAt === null ? 0 : Math.max(0, end - run.startedAt)
  const target = run.words[run.index]
  const matching = target
    ? [...run.draft].filter((letter, index) => letter === target[index]).length
    : 0
  const minutes = Math.max(1000, elapsed) / 60_000
  const attempts = run.hits + run.misses
  return {
    elapsed,
    wpm: Math.round((run.correctChars + matching) / 5 / minutes),
    raw: Math.round((run.rawChars + run.draft.length) / 5 / minutes),
    accuracy: attempts ? Math.round(run.hits / attempts * 100) : 100,
    errors: run.misses,
  }
}

export function describeTest(settings: Settings) {
  if (settings.mode === 'quote') return 'Quote'
  const options = [settings.punctuation && 'punctuation', settings.numbers && 'numbers'].filter(Boolean)
  const size = settings.mode === 'time' ? `${settings.duration}s` : `${settings.wordCount} words`
  return [size, ...options].join(' · ')
}
