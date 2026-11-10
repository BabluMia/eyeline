export type Script = { id: string; title: string; body: string; updatedAt: number }

export type Settings = {
  speed: number // 1–20
  fontSize: number // px
  lineHeight: number
  width: number // % of screen
  eyeline: number // % from top. Was `cue`; renamed so values saved under the old name reset once.
  align: 'left' | 'center'
  theme: number
  mirrorX: boolean
  flipY: boolean
  countdown: number // seconds, 0 = off
  lang: string // speech recognition language
}

const narrow = typeof window !== 'undefined' && window.innerWidth < 640

export const DEFAULTS: Settings = {
  speed: 5,
  fontSize: narrow ? 36 : 64,
  lineHeight: 1.45,
  width: narrow ? 100 : 78,
  eyeline: 6,
  align: 'left',
  theme: 0,
  mirrorX: false,
  flipY: false,
  countdown: 3,
  lang: 'en-US',
}

export const CUE = '#F5C542'

export const THEMES = [
  { name: 'Night', bg: '#0B0D12', fg: '#F2F2EC', cue: '#F5C542' },
  { name: 'Paper', bg: '#F2F2EC', fg: '#14171F', cue: '#B26B00' },
  { name: 'Phosphor', bg: '#03120D', fg: '#9BF2C4', cue: '#F5C542' },
  { name: 'Sodium', bg: '#140D03', fg: '#FFC86B', cue: '#FF8A5B' },
]

export const LANGS: [string, string][] = [
  ['en-US', 'English (US)'],
  ['en-GB', 'English (UK)'],
  ['en-IN', 'English (India)'],
  ['bn-BD', 'বাংলা'],
  ['hi-IN', 'हिन्दी'],
  ['es-ES', 'Español'],
  ['fr-FR', 'Français'],
]

/** Speaking pace used for the editor's time estimate. */
export const WPM = 150

export type Tok = { t: string; w?: number; note?: boolean }

// \p{M} keeps Bengali/Hindi vowel signs attached to their letters.
export const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '')

/** Splits a script into lines of tokens. Words get an index; [bracketed] text becomes a stage note. */
export function tokenize(body: string) {
  const lines: Tok[][] = []
  const words: string[] = []
  for (const line of body.split('\n')) {
    const toks: Tok[] = []
    for (const part of line.split(/(\[[^\]]*\])/)) {
      if (!part) continue
      if (part.startsWith('[') && part.endsWith(']')) {
        toks.push({ t: part.slice(1, -1), note: true })
        continue
      }
      for (const p of part.split(/(\s+)/)) {
        if (!p) continue
        const n = norm(p)
        if (n) {
          toks.push({ t: p, w: words.length })
          words.push(n)
        } else toks.push({ t: p })
      }
    }
    lines.push(toks)
  }
  return { lines, words }
}

/**
 * Finds where the speaker is: matches the last 1–3 heard words against the script
 * near `cur`. Returns the index of the next word to read, or -1.
 * ponytail: exact-word matching; add fuzzy matching if recognition misspells names a lot.
 */
export function matchWords(words: string[], heard: string[], cur: number): number {
  for (let k = Math.min(3, heard.length); k >= 1; k--) {
    const tail = heard.slice(-k)
    // A single common word ("the") is weak evidence, so only look a few words ahead.
    const end = Math.min(words.length, cur + (k === 1 ? 6 : 40))
    for (let i = Math.max(k - 1, cur - 3); i < end; i++)
      if (tail.every((w, j) => words[i - k + 1 + j] === w)) return i + 1
  }
  return -1
}

export const mmss = (sec: number) => {
  const t = Math.max(0, Math.round(sec))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}
