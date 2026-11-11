import { memo, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import {
  Camera, ChevronLeft, ChevronRight, Circle, FlipHorizontal2, FlipVertical2, Maximize, Mic, Minus, Pause, Play, Plus, RotateCcw, X,
} from 'lucide-react'
import { THEMES, matchWords, mmss, norm, tokenize, type Script, type Settings, type Tok } from './lib.ts'

type Props = {
  script: Script
  position: string // e.g. "2/5"
  onPrev?: () => void // undefined when there's only one script
  onNext?: () => void
  settings: Settings
  set: (p: Partial<Settings>) => void
  onExit: () => void
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** The eyeline marker: a cue-light triangle pointing at the line being read. */
export function Arrow({ color, flip, className = 'h-6 w-5' }: { color: string; flip?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 10 12" className={className} style={{ transform: flip ? 'scaleX(-1)' : undefined }} aria-hidden>
      <path d="M0 0L10 6L0 12Z" fill={color} />
    </svg>
  )
}

const Text = memo(function Text({ lines, read, cue }: { lines: Tok[][]; read: number; cue: string }) {
  return (
    <>
      {lines.map((toks, i) => (
        <p key={i} dir="auto" className="min-h-[1lh]">
          {toks.map((t, j) =>
            t.note ? (
              <span key={j} className="mx-[0.2em] align-middle font-mono text-[0.42em] font-medium uppercase tracking-widest" style={{ color: cue }}>
                {t.t}
              </span>
            ) : t.w === undefined ? (
              t.t
            ) : (
              <span key={j} data-w={t.w} className={`transition-opacity duration-300 ${t.w < read ? 'opacity-35' : ''}`}>
                {t.t}
              </span>
            ),
          )}
        </p>
      ))}
    </>
  )
})

export default function Prompter({ script, position, onPrev, onNext, settings: s, set, onExit }: Props) {
  const theme = THEMES[s.theme] ?? THEMES[0]
  const { lines, words } = useMemo(() => tokenize(script.body), [script.body])
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const pos = useRef(0)
  const hideTimer = useRef(0)

  const [playing, setPlaying] = useState(false)
  const [count, setCount] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [m, setM] = useState({ top: 0, max: 1 })
  const [hud, setHud] = useState(true)
  const [voice, setVoice] = useState(false)
  const [wordIdx, setWordIdx] = useState(0)
  const [cam, setCam] = useState<MediaStream | null>(null)
  const [rec, setRec] = useState<MediaRecorder | null>(null)
  const [recStart, setRecStart] = useState(0)
  const [, tick] = useState(0)
  const [msg, setMsg] = useState('')
  const [dragging, setDragging] = useState(false)

  const pxPerSec = s.speed * s.fontSize * 0.12
  const speedRef = useRef(pxPerSec)
  speedRef.current = pxPerSec
  const lineH = s.fontSize * s.lineHeight
  const show = hud || !playing

  const measure = () => {
    const el = box.current
    if (el) setM({ top: el.scrollTop, max: Math.max(1, el.scrollHeight - el.clientHeight) })
  }
  useEffect(measure, [s.fontSize, s.lineHeight, s.width, lines])

  // Auto-scroll. Keeps a float position so slow speeds don't stall on integer scrollTop.
  useEffect(() => {
    if (!playing) return
    const el = box.current!
    let last = performance.now()
    let raf = 0
    pos.current = el.scrollTop
    const step = (now: number) => {
      const dt = Math.min(now - last, 100) // a background tab shouldn't jump the text
      last = now
      if (Math.abs(el.scrollTop - pos.current) > 2) pos.current = el.scrollTop // user scrolled by hand
      pos.current += (speedRef.current * dt) / 1000
      el.scrollTop = pos.current
      setElapsed((e) => e + dt)
      if (pos.current >= el.scrollHeight - el.clientHeight - 1) return setPlaying(false)
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  // Countdown before the first scroll.
  useEffect(() => {
    if (!count) return
    const t = setTimeout(() => {
      if (count === 1) setPlaying(true)
      setCount(count - 1)
    }, 1000)
    return () => clearTimeout(t)
  }, [count])

  // Voice follow: listen, match spoken words, keep the next word on the eyeline.
  const idxRef = useRef(0)
  idxRef.current = wordIdx
  useEffect(() => {
    if (!voice) return
    const w = window as unknown as Record<string, (new () => any) | undefined>
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!SR) {
      setMsg('Voice follow needs Chrome or Edge.')
      setVoice(false)
      return
    }
    let alive = true
    const r = new SR()
    r.continuous = true
    r.interimResults = true
    r.lang = s.lang
    r.onresult = (e: any) => {
      let said = ''
      for (let i = e.resultIndex; i < e.results.length; i++) said += e.results[i][0].transcript + ' '
      const heard = said.split(/\s+/).map(norm).filter(Boolean)
      const next = matchWords(words, heard, idxRef.current)
      if (next >= 0) setWordIdx(next)
    }
    r.onerror = (e: any) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        alive = false
        setMsg('Microphone blocked. Allow it from the address bar, then turn voice follow on again.')
        setVoice(false)
      }
    }
    r.onend = () => {
      if (alive) try { r.start() } catch { /* already restarting */ }
    }
    r.start()
    return () => {
      alive = false
      r.stop()
    }
  }, [voice, s.lang, words])

  // Voice target: the next word's line sits on the eyeline, nudged up by how far along
  // the line that word is, so the text drifts continuously instead of hopping line by line.
  const voiceTarget = useRef<number | null>(null)
  useEffect(() => {
    if (!voice) return
    const el = box.current!
    const span = el.querySelector<HTMLElement>(`[data-w="${Math.min(wordIdx, words.length - 1)}"]`)
    const line = span?.parentElement
    if (!span || !line) return
    const along = line.clientWidth ? clamp((span.offsetLeft - line.offsetLeft) / line.clientWidth, 0, 1) : 0
    const next = Math.max(0, span.offsetTop - (el.clientHeight * s.eyeline) / 100 + along * lineH)
    const prev = voiceTarget.current
    if (prev !== null && next < prev && prev - next < lineH) return // recognition jitter, not a re-read
    voiceTarget.current = next
  }, [wordIdx, voice, words.length, s.eyeline, lineH])

  // Glide toward the voice target every frame (exponential easing, ~0.4 s to settle).
  useEffect(() => {
    if (!voice) return
    const el = box.current!
    let last = performance.now()
    let raf = 0
    pos.current = el.scrollTop
    const step = (now: number) => {
      const dt = Math.min(now - last, 100)
      last = now
      if (Math.abs(el.scrollTop - pos.current) > 2) {
        pos.current = el.scrollTop // user scrolled by hand: follow them until the next spoken word
        voiceTarget.current = null
      }
      const t = voiceTarget.current
      if (t !== null && Math.abs(t - pos.current) > 0.3) {
        pos.current += (t - pos.current) * (1 - Math.exp(-dt / 140))
        el.scrollTop = pos.current
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [voice])

  // Camera preview behind the text.
  useEffect(() => {
    if (video.current) video.current.srcObject = cam
  }, [cam])
  // Stop an active recording first (it downloads), then release the camera.
  useEffect(() => () => { if (rec && rec.state !== 'inactive') rec.stop() }, [rec])
  useEffect(() => () => cam?.getTracks().forEach((t) => t.stop()), [cam])
  useEffect(() => {
    if (!rec) return
    const t = setInterval(() => tick((n) => n + 1), 500)
    return () => clearInterval(t)
  }, [rec])

  // Keep the screen awake while prompting.
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    navigator.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {})
    return () => void lock?.release()
  }, [])

  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(''), 4500)
    return () => clearTimeout(t)
  }, [msg])

  const poke = () => {
    setHud(true)
    clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setHud(false), 2500)
  }

  const nearestWord = () => {
    const el = box.current!
    const y = el.scrollTop + (el.clientHeight * s.eyeline) / 100
    for (const span of el.querySelectorAll<HTMLElement>('[data-w]'))
      if (span.offsetTop + span.offsetHeight > y) return Number(span.dataset.w)
    return 0
  }

  const toggle = () => {
    if (voice) setVoice(false)
    if (playing || count) {
      setPlaying(false)
      setCount(0)
    } else if (s.countdown && (box.current?.scrollTop ?? 0) < 4) setCount(s.countdown)
    else setPlaying(true)
  }
  const restart = () => {
    setPlaying(false)
    setCount(0)
    setElapsed(0)
    setWordIdx(0)
    pos.current = 0
    box.current?.scrollTo({ top: 0 })
  }

  // Switched script (N / P): back to the top, paused, ready for Space. Camera, recording and voice keep running.
  const shownId = useRef(script.id)
  useEffect(() => {
    if (shownId.current === script.id) return
    shownId.current = script.id
    restart()
    voiceTarget.current = null
    setMsg(script.title.trim() || 'Untitled script')
  }, [script.id])
  const nudge = (dir: number) => box.current?.scrollBy({ top: dir * lineH, behavior: 'smooth' })
  const speed = (d: number) => set({ speed: clamp(s.speed + d, 1, 20) })
  const size = (d: number) => set({ fontSize: clamp(s.fontSize + d, 20, 160) })
  const toggleVoice = () => {
    if (!voice) {
      setPlaying(false)
      setCount(0)
      setWordIdx(nearestWord())
    }
    setVoice(!voice)
  }
  const toggleCam = async (): Promise<MediaStream | null> => {
    if (cam) {
      setCam(null)
      return null
    }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true })
      setCam(st)
      return st
    } catch {
      setMsg('Camera blocked. Allow camera and microphone from the address bar.')
      return null
    }
  }
  const toggleRec = async () => {
    if (rec) return rec.stop()
    const st = cam ?? (await toggleCam())
    if (!st) return
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t))
    const r = new MediaRecorder(st, mime ? { mimeType: mime } : undefined)
    const chunks: Blob[] = []
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    r.onstop = () => {
      const blob = new Blob(chunks, { type: r.mimeType })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
      a.download = `${script.title.trim() || 'take'} ${stamp}.${r.mimeType.includes('mp4') ? 'mp4' : 'webm'}`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      setRec(null)
      setMsg('Take saved to your downloads.')
    }
    r.start(1000)
    setRec(r)
    setRecStart(Date.now())
  }
  const fullscreen = () => {
    const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
    if (!p) setMsg("Full screen isn't available in this browser.")
    p?.catch(() => setMsg("Full screen isn't available in this browser."))
  }
  const exit = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    onExit()
  }

  // Keyboard shortcuts. Rebound every render so handlers always see current state.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.ctrlKey || e.metaKey || e.altKey || el.closest('input,select,textarea')) return
      if (el.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return // let the focused button act
      const keys: Record<string, () => void> = {
        ' ': toggle, ArrowUp: () => speed(0.5), ArrowDown: () => speed(-0.5),
        ArrowLeft: () => nudge(-1), ArrowRight: () => nudge(1),
        '+': () => size(4), '=': () => size(4), '-': () => size(-4),
        Home: restart, n: () => onNext?.(), p: () => onPrev?.(), m: () => set({ mirrorX: !s.mirrorX }), u: () => set({ flipY: !s.flipY }),
        v: toggleVoice, c: () => void toggleCam(), r: () => void toggleRec(), f: fullscreen, Escape: exit,
      }
      const fn = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key]
      if (!fn) return
      e.preventDefault()
      fn()
      poke()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const remaining = (m.max - m.top) / pxPerSec
  const status = rec
    ? { label: `Rec ${mmss((Date.now() - recStart) / 1000)}`, cls: 'bg-tally text-white', dot: true }
    : voice
      ? { label: 'Following voice', cls: 'bg-cue text-ink', dot: true }
      : playing
        ? { label: 'On air', cls: 'bg-tally text-white', dot: false }
        : { label: count ? 'Ready' : 'Standby', cls: 'bg-white/15 text-white/80', dot: false }

  return (
    <div className="fixed inset-0 overflow-hidden" style={{ background: theme.bg, color: theme.fg }} onMouseMove={poke} onTouchStart={poke}>
      {cam && (
        <>
          <video ref={video} autoPlay muted playsInline className="absolute inset-0 size-full -scale-x-100 object-cover" />
          <div className="absolute inset-0" style={{ background: theme.bg, opacity: 0.72 }} />
        </>
      )}

      {/* The stage flips as one piece, so glass rigs see exactly what the screen shows. */}
      <div className="absolute inset-0" style={{ transform: `scale(${s.mirrorX ? -1 : 1}, ${s.flipY ? -1 : 1})` }}>
        <div ref={box} onScroll={measure} onClick={toggle} className="no-scrollbar absolute inset-0 cursor-default overflow-y-auto select-none">
          <div
            className="relative mx-auto px-9 font-sans font-bold"
            style={{
              width: `${s.width}%`, minWidth: 'min(100%, 20rem)', fontSize: s.fontSize, lineHeight: s.lineHeight,
              textAlign: s.align, paddingTop: `${s.eyeline}dvh`, paddingBottom: `${100 - s.eyeline}dvh`,
            }}
          >
            <Text lines={lines} read={voice ? wordIdx : -1} cue={theme.cue} />
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: `${s.eyeline}%`, background: `linear-gradient(${theme.bg}d9, ${theme.bg}00)` }} />
        <div className="pointer-events-none absolute inset-x-0 flex items-center justify-between px-1.5" style={{ top: `${s.eyeline}%`, height: lineH }}>
          {[false, true].map((flip) => (
            <div
              key={String(flip)}
              title="Drag to move the eyeline"
              className={`pointer-events-auto flex h-full min-h-11 w-11 cursor-ns-resize touch-none items-center ${flip ? 'justify-end' : 'justify-start'}`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                setDragging(true)
              }}
              onPointerMove={(e) => {
                if (!dragging) return
                const h = window.innerHeight
                const y = s.flipY ? h - e.clientY : e.clientY // the stage is drawn upside down
                set({ eyeline: Math.round(clamp(((y - lineH / 2) / h) * 100, 5, 60)) })
              }}
              onPointerUp={() => setDragging(false)}
              onPointerCancel={() => setDragging(false)}
            >
              <Arrow color={theme.cue} flip={flip} className={`h-6 w-5 transition-transform ${dragging ? 'scale-125' : ''}`} />
            </div>
          ))}
        </div>
      </div>

      {/* Progress */}
      <div className="absolute inset-x-0 top-0 h-[3px] bg-white/10">
        <div className="h-full bg-cue" style={{ width: `${(m.top / m.max) * 100}%` }} />
      </div>

      {/* Top bar */}
      <div className={`pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3 transition-opacity duration-300 ${show ? 'opacity-100' : 'opacity-0'}`}>
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 font-display text-lg font-extrabold uppercase tracking-wider ${status.cls}`}>
          {status.dot && <span className="size-2 rounded-full bg-current motion-safe:animate-pulse" />}
          {status.label}
        </span>
        <span className="rounded-full bg-black/60 px-3 py-1.5 font-mono text-sm text-white tabular-nums">
          {mmss(elapsed / 1000)} <span className="text-white/45">/ −{mmss(remaining)}</span>
        </span>
      </div>

      {count > 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span key={count} className="font-display text-[38vh] leading-none font-extrabold motion-safe:animate-pop" style={{ color: theme.cue }}>
            {count}
          </span>
        </div>
      )}

      {msg && (
        <div role="status" className="absolute inset-x-0 bottom-24 flex justify-center px-4">
          <span className="rounded-lg bg-black/85 px-4 py-2 text-sm text-white">{msg}</span>
        </div>
      )}

      {/* Controls */}
      <div className={`absolute inset-x-0 bottom-0 flex justify-center p-3 transition duration-300 ${show ? '' : 'pointer-events-none translate-y-3 opacity-0'}`}>
        <div className="flex max-w-full flex-wrap items-center justify-center gap-1 rounded-[28px] bg-black/75 p-1.5 text-white ring-1 ring-white/10 backdrop-blur-md">
          <Btn label="Restart" k="Home" onClick={restart}><RotateCcw size={18} /></Btn>
          <button
            type="button" onClick={blurAfter(toggle)} aria-label={playing || count ? 'Pause' : 'Play'} title="Play / pause (Space)"
            className="grid size-12 place-items-center rounded-full bg-white text-black transition hover:bg-cue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cue"
          >
            {playing || count ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="translate-x-px" />}
          </button>
          <Step label="Speed" hint="↑ ↓" value={s.speed.toFixed(1)} onDec={() => speed(-0.5)} onInc={() => speed(0.5)} />
          <div className="flex items-center rounded-full bg-white/5">
            <Btn label="Previous script" k="P" disabled={!onPrev} onClick={() => onPrev?.()}><ChevronLeft size={18} /></Btn>
            <div className="w-11 text-center leading-none">
              <div className="font-mono text-sm tabular-nums">{position}</div>
              <div className="mt-0.5 font-mono text-[9px] tracking-widest text-white/45 uppercase">Script</div>
            </div>
            <Btn label="Next script" k="N" disabled={!onNext} onClick={() => onNext?.()}><ChevronRight size={18} /></Btn>
          </div>
          <Step label="Size" hint="− +" value={String(s.fontSize)} onDec={() => size(-4)} onInc={() => size(4)} />
          <Sep />
          <Btn label="Mirror" k="M" on={s.mirrorX} onClick={() => set({ mirrorX: !s.mirrorX })}><FlipHorizontal2 size={18} /></Btn>
          <Btn label="Upside down" k="U" on={s.flipY} onClick={() => set({ flipY: !s.flipY })}><FlipVertical2 size={18} /></Btn>
          <Sep />
          <Btn label="Voice follow" k="V" on={voice} onClick={toggleVoice}><Mic size={18} /></Btn>
          <Btn label="Camera" k="C" on={!!cam} onClick={() => void toggleCam()}><Camera size={18} /></Btn>
          <Btn label={rec ? 'Stop recording' : 'Record take'} k="R" on={!!rec} onClick={() => void toggleRec()}>
            <Circle size={16} className="text-tally" fill="currentColor" />
          </Btn>
          <Sep />
          <Btn label="Full screen" k="F" onClick={fullscreen}><Maximize size={18} /></Btn>
          <Btn label="Back to editor" k="Esc" onClick={exit}><X size={18} /></Btn>
        </div>
      </div>
    </div>
  )
}

// Drop focus after a mouse click so Space keeps meaning play/pause.
const blurAfter = (fn: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
  fn()
  if (e.detail > 0) e.currentTarget.blur()
}

function Btn({ label, k, on, disabled, onClick, children }: { label: string; k?: string; on?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button" onClick={blurAfter(onClick)} aria-label={label} aria-pressed={on} disabled={disabled} title={k ? `${label} (${k})` : label}
      className={`grid size-10 place-items-center rounded-full transition disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cue ${on ? 'bg-white text-black' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}
    >
      {children}
    </button>
  )
}

function Step({ label, hint, value, onDec, onInc }: { label: string; hint: string; value: string; onDec: () => void; onInc: () => void }) {
  return (
    <div className="flex items-center rounded-full bg-white/5" title={`${label} (${hint})`}>
      <Btn label={`Less ${label.toLowerCase()}`} onClick={onDec}><Minus size={16} /></Btn>
      <div className="w-11 text-center leading-none">
        <div className="font-mono text-sm tabular-nums">{value}</div>
        <div className="mt-0.5 font-mono text-[9px] tracking-widest text-white/45 uppercase">{label}</div>
      </div>
      <Btn label={`More ${label.toLowerCase()}`} onClick={onInc}><Plus size={16} /></Btn>
    </div>
  )
}

const Sep = () => <span className="mx-0.5 hidden h-6 w-px bg-white/15 sm:block" aria-hidden />
