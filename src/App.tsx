import { useEffect, useId, useState, type ReactNode } from 'react'
import { FileUp, FlipHorizontal2, FlipVertical2, GripVertical, Plus, Trash2 } from 'lucide-react'
import Prompter, { Arrow } from './Prompter'
import { CUE, DEFAULTS, LANGS, THEMES, WPM, mmss, tokenize, type Script, type Settings } from './lib.ts'

function useStored<T>(key: string, init: () => T) {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      if (raw) return JSON.parse(raw) as T
    } catch { /* private mode or corrupt value: fall back to defaults */ }
    return init()
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* storage blocked or full */ }
  }, [key, v])
  return [v, setV] as const
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const blank = (title = '', body = ''): Script => ({ id: uid(), title, body, updatedAt: Date.now() })
const countWords = (body: string) => tokenize(body).words.length

const SAMPLE = `Hi, and welcome to Eyeline. [smile]

Keep your eyes on the two amber arrows. They mark the eyeline, the spot right under your camera where your reading should happen.

Press Space to start. A short countdown gives you time to settle in. [breathe]

Use the up and down arrow keys to change the speed while you read. Plus and minus change the text size.

Turn on voice follow and the script waits for you. It scrolls only as fast as you speak, and it stops when you pause.

Words in square brackets, like the ones you just skipped, are notes to yourself. They show up small and are never read aloud.

Ready when you are. [pause] Let's record.`

export default function App() {
  const [scripts, setScripts] = useStored<Script[]>('eyeline.scripts', () => [blank('Welcome to Eyeline', SAMPLE)])
  const [activeId, setActiveId] = useStored('eyeline.active', () => '')
  const [saved, setSaved] = useStored<Partial<Settings>>('eyeline.settings', () => ({}))
  const [prompting, setPrompting] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const settings: Settings = { ...DEFAULTS, ...saved }
  const set = (p: Partial<Settings>) => setSaved((s) => ({ ...s, ...p }))
  const active = scripts.find((s) => s.id === activeId) ?? scripts[0]

  useEffect(() => {
    if (!scripts.length) setScripts([blank()])
  }, [scripts.length, setScripts])

  useEffect(() => {
    if (prompting) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        setPrompting(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prompting])

  if (!active) return null
  if (prompting) {
    const i = scripts.findIndex((s) => s.id === active.id)
    // Wraps around: next on the last script goes to the first, previous on the first goes to the last.
    const go = (d: number) => {
      if (scripts.length < 2) return undefined
      const s = scripts[(i + d + scripts.length) % scripts.length]
      return () => setActiveId(s.id)
    }
    return (
      <Prompter script={active} position={`${i + 1}/${scripts.length}`} onPrev={go(-1)} onNext={go(1)}
        settings={settings} set={set} onExit={() => setPrompting(false)} />
    )
  }

  const update = (p: Partial<Script>) =>
    setScripts((l) => l.map((s) => (s.id === active.id ? { ...s, ...p, updatedAt: Date.now() } : s)))
  const add = (s = blank()) => {
    setScripts((l) => [s, ...l])
    setActiveId(s.id)
  }
  const remove = (s: Script) => {
    if (!confirm(`Delete "${s.title || 'Untitled script'}"? This can't be undone.`)) return
    const rest = scripts.filter((x) => x.id !== s.id)
    if (!rest.length) rest.push(blank())
    setScripts(rest)
    if (s.id === active.id) setActiveId(rest[0].id)
  }
  /** Moves script `from` into the slot of script `to`. */
  const move = (from: string, to?: string) =>
    setScripts((l) => {
      const i = l.findIndex((s) => s.id === from)
      const j = l.findIndex((s) => s.id === to)
      if (i < 0 || j < 0 || i === j) return l
      const next = [...l]
      next.splice(j, 0, next.splice(i, 1)[0])
      return next
    })
  const importFile = async (f?: File) => {
    if (f) add(blank(f.name.replace(/\.[^.]+$/, ''), await f.text()))
  }
  const words = countWords(active.body)

  return (
    <div className="flex min-h-dvh flex-col bg-paper font-sans text-ink">
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-4 border-b border-rule bg-paper/90 px-4 backdrop-blur md:px-6">
        <div className="flex items-center gap-2">
          <Arrow color={CUE} className="h-4 w-3.5" />
          <span className="font-display text-2xl font-extrabold tracking-wide uppercase">Eyeline</span>
        </div>
        <button
          type="button" onClick={() => setPrompting(true)}
          className="inline-flex items-center gap-2.5 rounded-full bg-ink py-2 pr-4 pl-3 text-sm font-bold text-paper transition hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <span className="size-2.5 rounded-full bg-tally shadow-[0_0_0_3px_rgba(229,72,77,.3)]" />
          Start prompting
          <kbd className="hidden font-mono text-xs font-normal text-paper/55 sm:inline">Ctrl ↵</kbd>
        </button>
      </header>

      <div className="grid flex-1 md:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_340px]">
        {/* Script library */}
        <aside className="border-b border-rule p-3 md:border-r md:border-b-0">
          <div className="mb-2 flex items-center justify-between pl-2">
            <h2 className="font-mono text-xs tracking-widest text-slate uppercase">Scripts</h2>
            <div className="flex">
              <label title="Import a text file" className="grid size-8 cursor-pointer place-items-center rounded-md text-slate hover:bg-card hover:text-ink focus-within:ring-2 focus-within:ring-ink">
                <FileUp size={16} />
                <input type="file" accept=".txt,.md,text/plain" aria-label="Import a text file" className="sr-only"
                  onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = '' }} />
              </label>
              <button type="button" onClick={() => add()} title="New script" aria-label="New script"
                className="grid size-8 place-items-center rounded-md text-slate hover:bg-card hover:text-ink focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none">
                <Plus size={16} />
              </button>
            </div>
          </div>
          <ul className="no-scrollbar flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
            {scripts.map((sc, idx) => {
              const on = sc.id === active.id
              return (
                <li
                  key={sc.id} draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', sc.id) // Firefox won't start a drag without data
                    e.dataTransfer.effectAllowed = 'move'
                    setDragId(sc.id)
                  }}
                  onDragOver={(e) => {
                    if (!dragId) return
                    e.preventDefault()
                    if (dragId !== sc.id) move(dragId, sc.id)
                  }}
                  onDrop={(e) => e.preventDefault()}
                  onDragEnd={() => setDragId(null)}
                  className={`group relative w-48 shrink-0 cursor-grab active:cursor-grabbing md:w-auto ${dragId === sc.id ? 'opacity-40' : ''}`}
                >
                  <GripVertical size={12} aria-hidden className="absolute top-1/2 left-0.5 -translate-y-1/2 text-slate opacity-0 transition group-hover:opacity-100" />
                  <button type="button" onClick={() => setActiveId(sc.id)} aria-current={on || undefined}
                    title="Drag to reorder (or Alt + ↑ ↓)"
                    onKeyDown={(e) => {
                      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
                      e.preventDefault()
                      move(sc.id, scripts[idx + (e.key === 'ArrowUp' ? -1 : 1)]?.id)
                    }}
                    className={`w-full cursor-[inherit] rounded-md py-2 pr-9 pl-3 text-left transition focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none ${on ? 'bg-card shadow-sm ring-1 ring-rule' : 'hover:bg-card/60'}`}>
                    <span className="flex items-center gap-1.5">
                      {on && <Arrow color={CUE} className="h-2.5 w-2 shrink-0" />}
                      <span className="block truncate text-sm font-bold">{sc.title || 'Untitled script'}</span>
                    </span>
                    <span className="block font-mono text-[11px] text-slate">{countWords(sc.body)} words</span>
                  </button>
                  <button type="button" onClick={() => remove(sc)} aria-label={`Delete ${sc.title || 'Untitled script'}`} title="Delete"
                    className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded text-slate opacity-0 transition group-hover:opacity-100 hover:bg-tally/10 hover:text-tally focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-tally focus-visible:outline-none">
                    <Trash2 size={14} />
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>

        {/* Editor */}
        <main className="flex min-w-0 flex-col p-4 md:p-6">
          <input value={active.title} onChange={(e) => update({ title: e.target.value })} placeholder="Untitled script" aria-label="Script title"
            className="w-full bg-transparent font-display text-4xl font-extrabold tracking-wide uppercase outline-none placeholder:text-slate/40 md:text-5xl" />
          <textarea value={active.body} onChange={(e) => update({ body: e.target.value })} aria-label="Script" dir="auto"
            placeholder="Paste or type your script. Put notes to yourself in [square brackets]."
            className="mt-4 min-h-[55vh] w-full flex-1 resize-none rounded-xl border border-rule bg-card p-5 text-lg leading-relaxed outline-none transition placeholder:text-slate/60 focus:border-ink/30 focus:ring-4 focus:ring-ink/5 md:p-7" />
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs text-slate">
            <span>{words} words</span>
            <span>≈ {mmss((words / WPM) * 60)} at {WPM} wpm</span>
            <span>Saved in this browser</span>
          </p>
        </main>

        {/* Settings */}
        <aside className="space-y-7 border-t border-rule p-4 md:col-span-2 md:p-6 xl:sticky xl:top-14 xl:col-span-1 xl:h-[calc(100dvh-3.5rem)] xl:overflow-y-auto xl:border-t-0 xl:border-l">
          <Preview s={settings} body={active.body} />

          <Section title="Text">
            <Slider label="Size" value={settings.fontSize} min={20} max={160} step={2} unit="px" onChange={(v) => set({ fontSize: v })} />
            <Slider label="Line spacing" value={settings.lineHeight} min={1.1} max={2.2} step={0.05} onChange={(v) => set({ lineHeight: v })} fmt={(v) => v.toFixed(2)} />
            <Slider label="Column width" value={settings.width} min={40} max={100} unit="%" onChange={(v) => set({ width: v })} />
            <Seg label="Alignment" value={settings.align} options={[['left', 'Left'], ['center', 'Center']]} onChange={(v) => set({ align: v })} />
            <div>
              <div className="mb-1.5 text-sm">Colors</div>
              <div className="grid grid-cols-4 gap-2">
                {THEMES.map((t, i) => (
                  <button key={t.name} type="button" onClick={() => set({ theme: i })} aria-pressed={settings.theme === i} title={t.name}
                    className={`rounded-lg p-0.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${settings.theme === i ? 'ring-2 ring-ink' : 'ring-1 ring-rule hover:ring-slate'}`}>
                    <span className="grid h-10 place-items-center rounded-md font-bold" style={{ background: t.bg, color: t.fg }}>Aa</span>
                    <span className="mt-1 block text-[11px] text-slate">{t.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </Section>

          <Section title="Motion">
            <Slider label="Scroll speed" value={settings.speed} min={1} max={20} step={0.5} onChange={(v) => set({ speed: v })} fmt={(v) => v.toFixed(1)} />
            <Slider label="Eyeline height" value={settings.eyeline} min={5} max={60} unit="%" onChange={(v) => set({ eyeline: v })} />
            <Seg label="Countdown" value={settings.countdown} options={[[0, 'Off'], [3, '3 s'], [5, '5 s']]} onChange={(v) => set({ countdown: v })} />
          </Section>

          <Section title="Glass rig" note="Flip the text for beam-splitter teleprompters.">
            <div className="grid grid-cols-2 gap-2">
              <Toggle on={settings.mirrorX} onClick={() => set({ mirrorX: !settings.mirrorX })} icon={<FlipHorizontal2 size={16} />}>Mirror</Toggle>
              <Toggle on={settings.flipY} onClick={() => set({ flipY: !settings.flipY })} icon={<FlipVertical2 size={16} />}>Upside down</Toggle>
            </div>
          </Section>

          <Section title="Voice follow" note="Scrolls as you speak. Works in Chrome and Edge; your browser may send audio to its speech service.">
            <label className="block text-sm">
              Language
              <select value={settings.lang} onChange={(e) => set({ lang: e.target.value })}
                className="mt-1.5 block w-full rounded-lg border border-rule bg-card px-3 py-2 focus:ring-2 focus:ring-ink focus:outline-none">
                {LANGS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </label>
          </Section>

          <Section title="Shortcuts">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {[
                ['Space', 'Play / pause'], ['↑ ↓', 'Speed'], ['← →', 'Back / forward a line'], ['− +', 'Text size'],
                ['Home', 'Back to top'], ['N / P', 'Next / previous script'], ['V','Voice follow'], ['C', 'Camera'], ['R', 'Record take'],
                ['M / U', 'Mirror / upside down'], ['F', 'Full screen'], ['Esc', 'Back to editor'],
              ].map(([k, d]) => (
                <div key={k} className="contents">
                  <dt><kbd className="rounded border border-rule bg-card px-1.5 py-0.5 font-mono text-xs">{k}</kbd></dt>
                  <dd className="text-slate">{d}</dd>
                </div>
              ))}
            </dl>
          </Section>
        </aside>
      </div>

      <footer className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t border-rule px-4 py-4 text-sm text-slate">
        <span>© 2026 Eyeline</span>
        <span aria-hidden>·</span>
        <span>Design &amp; Developed by</span>
        <a href="https://agencio.xyz" target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-bold text-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
          <img src="/agencio-mark.png" alt="" width={24} height={18} />
          Agencio
        </a>
      </footer>
    </div>
  )
}

function Preview({ s, body }: { s: Settings; body: string }) {
  const t = THEMES[s.theme] ?? THEMES[0]
  const k = 0.22 // preview scale against a ~1280px wide screen
  return (
    <div className="relative aspect-video overflow-hidden rounded-xl ring-1 ring-ink/10" style={{ background: t.bg }} aria-label="Prompter preview" role="img">
      <div className="absolute inset-0" style={{ transform: `scale(${s.mirrorX ? -1 : 1}, ${s.flipY ? -1 : 1})` }}>
        <div className="absolute inset-x-0 font-bold" style={{ top: `${s.eyeline}%`, color: t.fg, fontSize: s.fontSize * k, lineHeight: s.lineHeight, textAlign: s.align }}>
          <div className="mx-auto px-2" style={{ width: `${s.width}%` }}>
            {body.replace(/\[[^\]]*\]/g, '').split(/\s+/).slice(0, 80).join(' ') || 'Your script appears here.'}
          </div>
        </div>
        <div className="absolute inset-x-0 top-0" style={{ height: `${s.eyeline}%`, background: `linear-gradient(${t.bg}d9, ${t.bg}00)` }} />
        <div className="absolute inset-x-0 flex items-center justify-between px-0.5" style={{ top: `${s.eyeline}%`, height: s.fontSize * k * s.lineHeight }}>
          <Arrow color={t.cue} className="h-2.5 w-2" />
          <Arrow color={t.cue} flip className="h-2.5 w-2" />
        </div>
      </div>
    </div>
  )
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="font-mono text-xs tracking-widest text-slate uppercase">{title}</h3>
      {note && <p className="mt-1 text-xs text-slate">{note}</p>}
      <div className="mt-3 space-y-4">{children}</div>
    </section>
  )
}

function Slider({ label, value, min, max, step = 1, unit = '', fmt = String, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; fmt?: (v: number) => string; onChange: (v: number) => void
}) {
  const id = useId()
  return (
    <div>
      <div className="flex justify-between text-sm">
        <label htmlFor={id}>{label}</label>
        <span className="font-mono text-xs text-slate tabular-nums">{fmt(value)}{unit}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-ink" />
    </div>
  )
}

function Seg<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <div className="mb-1.5 text-sm">{label}</div>
      <div className="flex rounded-lg bg-rule/60 p-0.5">
        {options.map(([v, name]) => (
          <button key={String(v)} type="button" onClick={() => onChange(v)} aria-pressed={value === v}
            className={`flex-1 rounded-md py-1.5 text-sm transition focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none ${value === v ? 'bg-card font-bold shadow-sm' : 'text-slate hover:text-ink'}`}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

function Toggle({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${on ? 'bg-ink font-bold text-paper' : 'bg-card ring-1 ring-rule hover:ring-slate'}`}>
      {icon}
      {children}
    </button>
  )
}
