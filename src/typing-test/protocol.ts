import type { Outfit } from './catalog.ts'
export const duelSeconds = 60
export type Entry = { name: string; opponent: string; hits: number; taken: number; elapsed: number }

export type Request =
  | { type: 'board' }
  | { type: 'create' | 'join' | 'random'; name: string; code: string }
  | { type: 'word'; word: string; index: number }

export type Reply =
  | { type: 'board'; entries: Entry[] }
  | { type: 'error'; message: string }
  | { type: 'waiting'; code: string }
  | { type: 'start'; words: string[]; opponent: string; delay: number; outfit: Outfit; rival: Outfit }
  | { type: 'score'; hits: number; taken: number; elapsed: number; finished: boolean }
