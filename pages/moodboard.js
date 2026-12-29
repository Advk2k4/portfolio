// Stage 1 moodboard and plan for the Night Ride Lab rebuild.
// INTERNAL: not linked from the site, marked noindex, and deleted before the rebuild is merged.

import Head from 'next/head'
import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import { Instrument_Serif, Fraunces, Source_Sans_3 } from 'next/font/google'
import { PALETTE, TEXT_SAFE, HEX, contrast } from '../components/night/palette'
import { MATERIALS } from '../components/night/materialsData'

const instrument = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-instrument' })
const fraunces = Fraunces({ subsets: ['latin'], axes: ['opsz', 'SOFT'], variable: '--font-fraunces' })
const sourceSans = Source_Sans_3({ subsets: ['latin'], variable: '--font-source' })

const World = dynamic(() => import('../components/night/World'), { ssr: false, loading: () => <StagePoster /> })
const Materials = dynamic(() => import('../components/night/Materials'), { ssr: false })

// clockwise rounded-rectangle loop starting top-left, like the road in the world
const ROAD_D = 'M60 15 H240 A40 40 0 0 1 280 55 V65 A40 40 0 0 1 240 105 H60 A40 40 0 0 1 20 65 V55 A40 40 0 0 1 60 15 Z'
const LEAN = 'cubic-bezier(0.65, 0, 0.25, 1)'

function StagePoster() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-navy font-mono text-[11px] uppercase tracking-[0.18em] text-flood/60">
      Warming up the engine
    </div>
  )
}

function useNarrow() {
  const [n, setN] = useState(false)
  useEffect(() => {
    const m = window.matchMedia('(max-width: 700px)')
    const f = () => setN(m.matches)
    f()
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return n
}

function Kicker({ n, children }) {
  return (
    <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-shack/60">
      <span className="text-volt-ink">{n}</span> {children}
    </p>
  )
}

function Section({ n, title, children, intro }) {
  return (
    <section className="border-t border-shack/10 py-16 sm:py-24">
      <Kicker n={n}>{title}</Kicker>
      {intro && <p className="mt-4 max-w-2xl text-lg leading-relaxed text-shack/75">{intro}</p>}
      <div className="mt-10">{children}</div>
    </section>
  )
}

// ---------------------------------------------------------------- the composed still, as a hero mock
function HeroMock({ display }) {
  const narrow = useNarrow()
  const face = display === 'fraunces' ? 'var(--font-fraunces)' : 'var(--font-instrument)'
  return (
    <div>
      <div className="flex items-center justify-between rounded-full border border-shack/15 bg-madrid/90 px-5 py-3 text-sm">
        <span className="font-semibold tracking-tight" style={{ fontFamily: face, fontSize: 20 }}>
          Aadvik Mishra
        </span>
        <span className="hidden gap-6 text-shack/70 md:flex">
          <span>Work</span>
          <span>Experience</span>
          <span>About</span>
          <span>Personal</span>
          <span>Contact</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="hidden font-mono text-[11px] uppercase tracking-[0.14em] text-shack/50 sm:inline">Plain view</span>
          <span className="rounded-full bg-shack px-4 py-1.5 text-madrid">Resume</span>
        </span>
      </div>

      <div className="mt-10 grid items-end gap-8 sm:mt-14 lg:grid-cols-[1.4fr_1fr]">
        <h1 className="leading-[0.88] tracking-[-0.02em] text-shack" style={{ fontFamily: face, fontSize: 'clamp(3.6rem, 11vw, 9.5rem)', fontWeight: display === 'fraunces' ? 500 : 400 }}>
          Aadvik Mishra
        </h1>
        <div className="pb-3">
          <p className="max-w-sm text-lg leading-snug text-shack/80" style={{ fontFamily: 'var(--font-source)' }}>
            Embedded engineer. I build devices from the board up: firmware, PCBs and the model that runs on them.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <span className="inline-flex min-h-[48px] items-center rounded-full bg-shack px-6 font-semibold text-madrid">View projects</span>
            <span className="inline-flex min-h-[48px] items-center rounded-full border border-shack/30 px-6 font-semibold text-shack">Resume</span>
          </div>
        </div>
      </div>

      <div className="grain relative mt-10 aspect-[4/5] overflow-hidden rounded-[28px] bg-navy sm:aspect-[16/9]">
        <World narrow={narrow} labels={!narrow} className="!absolute inset-0" />
        <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4 sm:bottom-6 sm:left-6 sm:right-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-flood/70">Still frame · Night Ride Lab · Stage 1</p>
          <span className="pointer-events-auto rounded-full border border-flood/30 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-flood">Ride the site →</span>
        </div>
        {/* road-line progress indicator, as it will sit along the stage edge */}
        <div className="pointer-events-none absolute left-6 right-6 top-5 h-px bg-flood/20">
          <div className="h-px w-[18%] bg-flood" />
          {[0, 18, 36, 54, 72, 90].map((x, i) => (
            <span key={x} className={`absolute top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full ${i === 1 ? 'bg-volt' : 'bg-flood/40'}`} style={{ left: `${x}%` }} />
          ))}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- palette
function Palette() {
  const pairs = [
    ['shack', 'madrid', 'Body text on the page'],
    ['navy', 'madrid', 'Headings on the page'],
    ['flood', 'navy', 'Text on dark stages'],
    ['gold', 'navy', 'Small gold labels on dark'],
    ['coral', 'navy', 'Cafe labels on dark'],
    ['bench', 'madrid', 'Project category labels'],
    ['volt', 'madrid', 'Signal Blue as text (fails)'],
    ['volt', 'navy', 'Signal Blue as text on dark (fails)'],
    ['gold', 'madrid', 'Gold as text on the page (fails)'],
    ['coral', 'madrid', 'Coral as text on the page (fails)'],
  ]
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Object.entries(PALETTE).map(([k, c]) => (
          <div key={k} className="overflow-hidden rounded-2xl border border-shack/10">
            <div className="h-24" style={{ background: c.hex }} />
            <div className="p-3">
              <p className="font-semibold">{c.name}</p>
              <p className="font-mono text-xs text-shack/60">{c.hex}</p>
              <p className="mt-2 text-sm leading-snug text-shack/70">{c.use}</p>
            </div>
          </div>
        ))}
      </div>
      <h3 className="mt-12 font-semibold">Text-safe accent shades (added)</h3>
      <p className="mt-2 max-w-2xl text-shack/70">
        Signal Blue, gold and coral are bright enough for light and large type, but not for small text. These shades keep links and labels at WCAG AA. The bright versions stay for the cursor trail, the scope trace, focus rings and glows.
      </p>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {Object.values(TEXT_SAFE).map((t) => (
          <div key={t.hex} className={`rounded-2xl p-4 ${t.on === 'madrid' ? 'border border-shack/10 bg-madrid' : 'bg-navy'}`}>
            <p className="font-semibold" style={{ color: t.hex }}>
              View projects →
            </p>
            <p className={`mt-1 font-mono text-xs ${t.on === 'madrid' ? 'text-shack/60' : 'text-flood/60'}`}>
              {t.hex} · {t.ratio}:1 · {t.use}
            </p>
          </div>
        ))}
      </div>
      <h3 className="mt-12 font-semibold">Contrast check (WCAG 2.1, computed on this page)</h3>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="font-mono text-[11px] uppercase tracking-[0.12em] text-shack/50">
            <tr>
              <th className="py-2 pr-4 font-normal">Sample</th>
              <th className="py-2 pr-4 font-normal">Pair</th>
              <th className="py-2 pr-4 font-normal">Ratio</th>
              <th className="py-2 font-normal">Small text</th>
            </tr>
          </thead>
          <tbody>
            {pairs.map(([fg, bg, note]) => {
              const r = contrast(HEX[fg], HEX[bg])
              return (
                <tr key={fg + bg} className="border-t border-shack/10">
                  <td className="py-2 pr-4">
                    <span className="rounded-md px-2 py-1 text-sm" style={{ color: HEX[fg], background: HEX[bg] }}>
                      Sample text
                    </span>
                  </td>
                  <td className="py-2 pr-4">
                    {PALETTE[fg].name} on {PALETTE[bg].name}
                    <span className="block text-xs text-shack/55">{note}</span>
                  </td>
                  <td className="py-2 pr-4 font-mono">{r.toFixed(2)}:1</td>
                  <td className={`py-2 font-mono ${r >= 4.5 ? 'text-bench' : 'text-[#B3261E]'}`}>{r >= 4.5 ? 'AA pass' : r >= 3 ? 'large only' : 'fail'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-10 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-navy p-6 text-flood">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-flood/60">Signature pair</p>
          <p className="mt-3 text-2xl" style={{ fontFamily: 'var(--font-instrument)' }}>
            Gold is jewellery. <span style={{ color: HEX.gold }}>A rule, a label, a lamp.</span>
          </p>
          <div className="mt-4 h-px w-24" style={{ background: HEX.gold }} />
          <p className="mt-4 text-sm" style={{ color: TEXT_SAFE.voltLit.hex }}>
            Signal Blue is the one thing that moves: links, trail, trace →
          </p>
        </div>
        <div className="rounded-2xl p-6" style={{ background: '#2A1F2A' }}>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-flood/60">Coral stays home</p>
          <p className="mt-3 text-2xl text-flood" style={{ fontFamily: 'var(--font-instrument)' }}>
            Only near the cafe and the sunset, <span style={{ color: HEX.coral }}>never with Signal Blue on the same screen.</span>
          </p>
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- type
function Type({ display, setDisplay }) {
  const faces = [
    { id: 'instrument', name: 'Instrument Serif', css: 'var(--font-instrument)', weight: 400, why: 'Recommended. Tall, narrow and high-contrast: reads like a tunnel inscription and a poetry cover at once. One weight, so it is light to load.' },
    { id: 'fraunces', name: 'Fraunces', css: 'var(--font-fraunces)', weight: 500, why: 'Alternative. Softer and warmer, with an optical-size axis. Heavier to load and a little more playful than calm.' },
  ]
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        {faces.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setDisplay(f.id)}
            aria-pressed={display === f.id}
            className={`rounded-3xl border p-6 text-left transition-colors ${display === f.id ? 'border-volt bg-white' : 'border-shack/10 hover:border-shack/30'}`}
          >
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-shack/55">Display · {f.name}</span>
            <span className="mt-4 block leading-[0.9] tracking-[-0.02em]" style={{ fontFamily: f.css, fontWeight: f.weight, fontSize: 'clamp(3rem, 7vw, 5.5rem)' }}>
              Aadvik Mishra
            </span>
            <span className="mt-3 block text-2xl" style={{ fontFamily: f.css, fontWeight: f.weight }}>
              The comeback starts in the tunnel.
            </span>
            <span className="mt-4 block text-sm leading-relaxed text-shack/70">{f.why}</span>
            <span className="mt-4 inline-block font-mono text-[11px] uppercase tracking-[0.14em] text-volt-ink">{display === f.id ? 'Shown in the hero above' : 'Click to preview in the hero'}</span>
          </button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="rounded-3xl border border-shack/10 p-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-shack/55">Body · Source Sans 3</p>
          <p className="mt-4 text-[17px] leading-[1.65] text-shack/85" style={{ fontFamily: 'var(--font-source)' }}>
            A battery-powered digital thermometer on a PCB I designed in KiCad: an ATtiny85, a TMP36 sensor and an SSD1306 OLED. Humanist, open and readable at small sizes.
          </p>
        </div>
        <div className="rounded-3xl bg-navy p-6 text-flood">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-flood/55">Mono · Geist Mono (kept)</p>
          <div className="mt-4 space-y-1.5 font-mono text-[13px] uppercase tracking-[0.12em]">
            <p>
              <span style={{ color: TEXT_SAFE.voltLit.hex }}>PROJECT_01</span> ECHOSAFE
            </p>
            <p>MIC_ARRAY 4 · FWD 3 MS</p>
            <p>LAT 42.37 / LON -72.52</p>
            <p className="text-flood/55">TEMP 26.6 °C</p>
          </div>
        </div>
        <div className="flex flex-col justify-between rounded-3xl border border-shack/10 p-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-shack/55">The one stamped touch</p>
          <div className="mt-4 flex items-center gap-4">
            <span className="stamp">Garage · Amherst MA</span>
            <span className="stamp stamp-gold">Logged · 5 km</span>
          </div>
          <p className="mt-4 text-sm text-shack/65">A rubber-stamp mark in mono for personal notes only. No script font, no extra download.</p>
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- labels: recommended vs excluded
function LabelStudy() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="relative h-72 overflow-hidden rounded-3xl bg-navy p-6 sm:h-64">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-flood/60">Recommended · Igloo-style scan label</p>
        <div className="absolute bottom-10 left-16 h-24 w-24 rounded-full border border-flood/15 bg-[radial-gradient(circle_at_35%_35%,#2A3358,#0B1026)]" />
        <span className="absolute bottom-[136px] left-[150px] h-2 w-2 rounded-full bg-volt ring-4 ring-volt/25" />
        <span className="absolute bottom-[140px] left-[154px] h-px w-20 origin-left -rotate-[30deg] bg-volt/80" />
        <div className="absolute bottom-[170px] left-[200px] sm:left-[226px] font-mono text-[11px] uppercase leading-relaxed tracking-[0.14em] text-flood">
          <span style={{ color: TEXT_SAFE.voltLit.hex }}>02</span> EchoSafe
          <br />
          <span className="text-flood/55">MIC_ARRAY 4 · ESP32-S3</span>
        </div>
        <p className="absolute bottom-5 left-6 right-6 text-sm text-flood/70">Warm white type, one thin Signal Blue leader, lots of air. Gold never carries the label.</p>
      </div>
      <div className="relative h-72 overflow-hidden rounded-3xl p-6 sm:h-64" style={{ background: '#1A1A1A' }}>
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#B3261E]">Excluded · gold-on-charcoal HUD (the Raiju look)</p>
        <div className="absolute inset-x-6 bottom-20 top-16 rounded-md border opacity-80 sm:bottom-14 sm:top-14" style={{ borderColor: HEX.gold }}>
          <div className="m-3 font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: HEX.gold }}>
            ▸ SYS.ONLINE ▸ PCB_CORE ▸ 98% ▸ TRACE_ACTIVE
            <div className="mt-3 h-px w-full" style={{ background: HEX.gold }} />
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-8 rounded border" style={{ borderColor: HEX.gold }} />
              ))}
            </div>
          </div>
        </div>
        <p className="absolute bottom-5 left-6 right-6 text-sm text-white/60">Boxed panels, gold everywhere, fake system readouts. Shown only so we both know what to avoid.</p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- motifs
function CircleWipe() {
  const overlay = useRef(null)
  const [busy, setBusy] = useState(false)
  const play = async (e) => {
    if (busy) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const { gsap } = await import('gsap')
    const x = e.clientX || window.innerWidth / 2
    const y = e.clientY || window.innerHeight / 2
    const el = overlay.current
    setBusy(true)
    if (reduced) {
      gsap.set(el, { clipPath: 'circle(150% at 50% 50%)', autoAlpha: 1 })
      setTimeout(() => {
        gsap.set(el, { autoAlpha: 0 })
        setBusy(false)
      }, 900)
      return
    }
    gsap
      .timeline({ onComplete: () => setBusy(false) })
      .set(el, { autoAlpha: 1, clipPath: `circle(0px at ${x}px ${y}px)` })
      .to(el, { clipPath: `circle(150vmax at ${x}px ${y}px)`, duration: 0.9, ease: 'power3.inOut' })
      .to(el, { clipPath: `circle(0px at ${window.innerWidth / 2}px ${window.innerHeight / 2}px)`, duration: 0.8, ease: 'power3.inOut', delay: 0.5 })
      .set(el, { autoAlpha: 0 })
  }
  return (
    <>
      <button type="button" onClick={play} className="inline-flex min-h-[48px] items-center gap-3 rounded-full bg-shack px-6 font-semibold text-madrid">
        <span className="h-3 w-3 rounded-full bg-volt" /> Play the circle wipe
      </button>
      <div ref={overlay} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center bg-shack opacity-0" style={{ visibility: 'hidden' }}>
        <div className="text-center text-flood">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-flood/60">
            <span style={{ color: TEXT_SAFE.voltLit.hex }}>03</span> Next scene
          </p>
          <p className="mt-3 text-6xl" style={{ fontFamily: 'var(--font-instrument)' }}>
            The tunnel
          </p>
        </div>
      </div>
    </>
  )
}

function Motifs() {
  const [p, setP] = useState(30)
  const stops = ['Workbench', 'EchoSafe', 'Tunnel', 'Garage', 'Cafe', 'Pit stops']
  const road = useRef(null)
  const [dots, setDots] = useState([])
  useEffect(() => {
    const el = road.current
    const L = el.getTotalLength()
    setDots(stops.map((_, i) => {
      const q = el.getPointAtLength((i / stops.length) * L)
      return [q.x, q.y]
    }))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-3xl border border-shack/10 p-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-shack/55">The circle · wheel, ball, headlamp, dial, plate</p>
        <div className="mt-5 flex items-center gap-4">
          {[
            ['Wheel', 'border-[6px] border-shack'],
            ['Ball', 'bg-madrid shadow-[inset_-8px_-8px_0_rgba(17,17,20,0.08)] ring-1 ring-shack/20'],
            ['Headlamp', 'bg-flood shadow-[0_0_30px_rgba(255,243,214,0.9)] ring-2 ring-[#C9CCD2]'],
            ['Dial', 'border border-shack/40 bg-[conic-gradient(from_200deg,#2F6BFF_0_22%,transparent_22%)]'],
          ].map(([n, c]) => (
            <div key={n} className="text-center">
              <div className={`mx-auto h-14 w-14 rounded-full ${c}`} />
              <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-shack/55">{n}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-sm text-shack/70">Section changes use one circle that grows from whatever was clicked. Try it:</p>
        <div className="mt-4">
          <CircleWipe />
        </div>
      </div>
      <div className="rounded-3xl border border-shack/10 p-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-shack/55">The road line · scroll progress</p>
        <svg viewBox="0 0 300 120" className="mt-5 w-full" aria-hidden="true">
          <path d={ROAD_D} fill="none" stroke="#11111422" strokeWidth="14" />
          <path d={ROAD_D} fill="none" stroke={HEX.shack} strokeWidth="1.5" strokeDasharray="6 6" />
          <path ref={road} d={ROAD_D} fill="none" stroke={HEX.volt} strokeWidth="2.5" pathLength="100" strokeDasharray={`${p} 100`} />
          {dots.map(([x, y], i) => (
            <circle key={stops[i]} cx={x} cy={y} r="4" fill={p / 100 >= i / stops.length ? HEX.volt : HEX.madrid} stroke={HEX.shack} strokeWidth="1" />
          ))}
        </svg>
        <label className="mt-4 block text-sm text-shack/70">
          Drag to scrub the journey
          <input type="range" min="0" max="100" value={p} onChange={(e) => setP(+e.target.value)} className="mt-2 w-full accent-[#1D5EFF]" />
        </label>
        <p className="mt-2 font-mono text-xs text-shack/60">NOW AT · {stops[Math.min(stops.length - 1, Math.floor((p / 100) * stops.length))].toUpperCase()}</p>
      </div>
      <div className="rounded-3xl border border-shack/10 p-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-shack/55">The tunnel arch · frame for About and case-study headers</p>
        <div className="mt-5 flex justify-center">
          <div className="relative flex h-64 w-56 items-end justify-center overflow-hidden rounded-t-full border bg-navy pb-8" style={{ borderColor: HEX.gold }}>
            <div className="absolute inset-x-0 top-0 h-2/3 bg-[radial-gradient(circle_at_50%_100%,rgba(255,243,214,0.55),transparent_65%)]" />
            <p className="relative text-center text-4xl leading-none text-flood" style={{ fontFamily: 'var(--font-instrument)' }}>
              About
              <span className="mt-2 block font-mono text-[10px] uppercase tracking-[0.18em] text-flood/60">Walk out into the light</span>
            </p>
          </div>
        </div>
      </div>
      <div className="rounded-3xl border border-shack/10 p-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-shack/55">Film grain · thriller still, never over text</p>
        <div className="grain relative mt-5 h-64 overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_30%_20%,#2A2F45,#0B1026_70%)]">
          <div className="absolute left-[28%] top-0 h-full w-24 -skew-x-12 bg-gradient-to-b from-flood/25 to-transparent blur-md" />
          <p className="absolute bottom-5 left-5 max-w-[16rem] text-sm text-flood/80">One hard light, long shadow, a little dust in the beam. Grain at 6% opacity, switched off under text panels.</p>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- motion
function Motion() {
  const [go, setGo] = useState(false)
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
      <div className="rounded-3xl border border-shack/10 p-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-shack/55">The lean · cubic-bezier(0.65, 0, 0.25, 1)</p>
        <svg viewBox="0 0 200 140" className="mt-4 w-full max-w-xs" aria-hidden="true">
          <path d="M20 120 L180 120 M20 120 L20 20" stroke="#11111433" />
          <path d="M20 120 C 124 120, 140 20, 180 20" fill="none" stroke={HEX.volt} strokeWidth="2.5" />
          <path d="M20 120 C 60 -20, 120 160, 180 20" fill="none" stroke="#B3261E" strokeWidth="1.2" strokeDasharray="4 4" />
          <text x="120" y="132" className="font-mono" fontSize="8" fill="#B3261E">
            bouncy: no
          </text>
        </svg>
        <p className="mt-2 text-sm text-shack/70">Slow to start, smooth through the middle, settled at the end, like a heavy bike leaning into a corner. GSAP: power3.inOut.</p>
      </div>
      <div className="rounded-3xl border border-shack/10 p-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-shack/55">Try it</p>
        <div className="relative mt-6 h-16 rounded-full bg-[#17191F]">
          <div className="absolute inset-x-6 top-1/2 h-px border-t border-dashed border-madrid/50" />
          <div
            className="absolute top-1/2 h-10 w-10 -translate-y-1/2 rounded-full border-[5px] border-flood bg-shack shadow-[0_0_24px_rgba(255,243,214,0.6)]"
            style={{ left: go ? 'calc(100% - 52px)' : '12px', transition: `left 1.4s ${LEAN}` }}
          />
        </div>
        <button type="button" onClick={() => setGo((g) => !g)} className="mt-5 inline-flex min-h-[44px] items-center rounded-full border border-shack/25 px-5 text-sm font-semibold">
          {go ? 'Ride back' : 'Ride across'}
        </button>
        <ul className="mt-6 grid gap-2 text-sm text-shack/75 sm:grid-cols-2">
          <li>· Scope trace sweeping</li>
          <li>· Bench lamp flickers once in a while</li>
          <li>· Floodlights breathe very slightly</li>
          <li>· Cafe steam</li>
          <li>· The ball rolls a few cm and settles</li>
          <li>· Reduced motion: all of this stops</li>
        </ul>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- plan
const PLAN = [
  {
    title: 'The world and the camera',
    items: [
      'One diorama on a floating plinth (about 40 × 24 units): a rounded-rectangle coastal road with six stops in order: Workbench, EchoSafe, Tunnel, Garage, Cafe, Pit stops.',
      'Scroll drives one camera along a spline through hand-placed viewpoints, with a short dwell at each stop so labels can be read. Scrolling back reverses it. Native scroll always wins: no scroll-jacking, no snapping.',
      'Mouse parallax: a lean of 2 to 3 degrees, off on touch and under reduced motion.',
      'Labels are DOM elements pinned to 3D points (thin Signal Blue leader, warm white mono text), so they stay crisp and readable by screen readers.',
      'Ride mode (Stage 4, optional): arcade bike on the same road, headlamp on, stops glow on approach, Enter opens the project, Exit returns to the same scroll position.',
    ],
  },
  {
    title: 'Page structure (recruiter-proof)',
    items: [
      'Hero: name, one line, View projects + Resume. The stage sits below the type in a rounded frame on the Madrid White page. "Ride the site" is a small invitation under the stage.',
      'Work (EchoSafe first and largest, then the hardware, VLSI and ML projects as full case studies, web apps as short cards), Experience timeline, Skills as bench drawers, About in the tunnel arch, Personal pit lane, Contact.',
      'Every object that matters is also real HTML: titles, descriptions, links and metrics are in the DOM whether or not WebGL runs.',
      'Plain view toggle in the nav: removes the canvas and transitions and leaves the same content as a fast text-first page. Remembered per visitor.',
    ],
  },
  {
    title: 'Transitions, one system',
    items: [
      'Section to section: the circle wipe from the clicked object (or the screen centre).',
      'Scroll scenes: GSAP ScrollTrigger with scrub, so the camera follows scroll with a little inertia.',
      '3D to 2D: the clicked pit-stop sign or EchoSafe stays on screen while the case study slides in beside it; its header uses the tunnel arch. Closing reverses the same path. Each case study has its own URL hash so it can be shared.',
      'Cursor: a thin Signal Blue trail with a soft headlamp glow, about half a second long. Desktop fine pointers only, hidden over inputs, off under reduced motion.',
      'Loader: a speedometer needle that follows real loading progress, "WARMING UP THE ENGINE". Name, role and View projects are visible before it finishes.',
      'Reduced motion: no camera travel, no trail, no wipes. Each stop shows a composed still frame with the same content.',
    ],
  },
  {
    title: 'Performance approach',
    items: [
      'First paint is plain HTML and CSS. The 3D chunk (three.js, React Three Fiber, the scene) loads only after first paint and only when the stage is near the viewport.',
      'Everything is built from primitives in code: no model or texture files, so Draco and KTX2 are not needed. If a real asset is ever added, it gets Draco/KTX2 and is listed with its licence.',
      'Pixel ratio capped at 1.75 (1.5 on phones). drei PerformanceMonitor steps quality down: shadow map size, shadow-casting lights, then pixel ratio.',
      'Glows are sprites, not a bloom pass. Lights are limited per stop and only the nearby ones are switched on as the camera moves.',
      'The canvas pauses when off screen or when the tab is hidden; frameloop is on demand while idle.',
      'Budget: first-load JS no bigger than today (about 130 KB). The 3D chunk loads later, and I will report its size and a mobile Lighthouse run at every stage.',
    ],
  },
  {
    title: 'Dependencies added in this stage',
    items: [
      '@react-three/fiber 9.8.2 (MIT) and @react-three/drei 10.7.9 (MIT): React bindings and helpers for three.js, as the brief asks.',
      'gsap 3.15.1 (GSAP standard no-charge licence): scroll scrubbing, wipes and case-study choreography.',
      'Fonts come from Google through next/font at build time, so they are not packages: Instrument Serif (or Fraunces), Source Sans 3, Geist Mono.',
    ],
  },
  {
    title: 'Stages',
    items: [
      'Stage 2: page shell, nav, plain-view toggle, the stage with the workbench scene and the scroll camera moving between placeholder stops.',
      'Stage 3: EchoSafe exploded view, pit stops, case studies, 3D-to-2D transitions.',
      'Stage 4: tunnel and About, garage and Personal, cafe and poetry corner, ride mode with its exit.',
      'Stage 5: loader, cursor trail, optional sound, reduced-motion and accessibility passes, SEO, social image, final Lighthouse, placeholder and claims checklist.',
    ],
  },
]

const OPEN = [
  'EchoSafe physical shape (photo or description) before Stage 3. It stays under a cloth until then.',
  '[CONFIRM: battery] for the EchoSafe exploded view; no battery appears in the repo.',
  'The poetry couplet: a clearly marked placeholder for you to choose.',
  'Resume PDF without the phone number.',
  'MicroVibe: which description is right (site vs resume).',
  'Fooling a brain-computer interface: confirm "team lead".',
  'Whether to keep your portrait.',
  'Private "A + S" easter egg: built in Stage 2 or 4 for you to approve or remove before publishing.',
]

export default function Moodboard() {
  const [display, setDisplay] = useState('instrument')
  return (
    <div className={`${instrument.variable} ${fraunces.variable} ${sourceSans.variable} min-h-screen bg-madrid text-shack`} style={{ fontFamily: 'var(--font-source)' }}>
      <Head>
        <title>Moodboard · Night Ride Lab (internal)</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <main className="mx-auto max-w-[78rem] px-4 pb-24 pt-8 sm:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-shack/60">Night Ride Lab · Stage 1 · Moodboard and plan · Internal, not linked, noindex</p>
          <a href="/" className="font-mono text-[11px] uppercase tracking-[0.18em] text-volt-ink underline-offset-4 hover:underline">
            Back to the current site
          </a>
        </div>

        <HeroMock display={display} />

        <Section n="00" title="Feeling">
          <p className="max-w-4xl text-[clamp(1.8rem,4vw,3.2rem)] leading-[1.08] tracking-[-0.01em]" style={{ fontFamily: display === 'fraunces' ? 'var(--font-fraunces)' : 'var(--font-instrument)' }}>
            A floodlit Madrid night, a matte-black motorcycle on a wet coastal road, and a warm workbench lamp over a half-built device.
          </p>
          <p className="mt-4 text-shack/70">Elegant, cinematic and personal, with engineering precision underneath.</p>
        </Section>

        <Section n="01" title="Palette" intro="Eight colours. At most two accents on one screen. The page stays Madrid White; the night lives inside the stage.">
          <Palette />
        </Section>

        <Section n="02" title="Typography" intro="Big headline, one supporting line, then space. Pick the display face; the hero above updates.">
          <Type display={display} setDisplay={setDisplay} />
        </Section>

        <Section n="03" title="Labels" intro="Thin leader lines and small mono readouts pointing at 3D objects. Next to it, the look we are avoiding.">
          <LabelStudy />
        </Section>

        <Section n="04" title="Materials" intro="Rendered with the same lighting setup the world uses.">
          <MaterialsBlock />
        </Section>

        <Section n="05" title="Lighting" intro="Night is the default. One hard key light per scene, soft fill, long shadows.">
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              ['Bench lamp', 'Warm amber pool over the half-built device', 'radial-gradient(circle at 50% 18%, rgba(255,184,104,0.9), rgba(255,184,104,0.15) 38%, #120D0A 70%)'],
              ['Stadium floodlight', 'Cold white glare at the end of the tunnel', 'radial-gradient(ellipse at 50% 0%, rgba(255,243,214,0.95), rgba(160,180,255,0.2) 40%, #0B1026 75%)'],
              ['Headlamp', 'One round beam on the wet road', 'radial-gradient(ellipse at 50% 100%, rgba(255,243,214,0.85), rgba(255,243,214,0.08) 45%, #111114 75%)'],
            ].map(([t, d, bg]) => (
              <div key={t} className="grain relative h-64 overflow-hidden rounded-3xl" style={{ background: bg }}>
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-5 pt-12 text-flood">
                  <p className="font-semibold">{t}</p>
                  <p className="text-sm text-flood/75">{d}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section n="06" title="Shapes and motifs">
          <Motifs />
        </Section>

        <Section n="07" title="Motion">
          <Motion />
        </Section>

        <Section n="08" title="Never">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {['A developer template with a particle background', 'A fan page for a club or a motorcycle brand', 'A video game that hides the resume', 'Neon cyberpunk', 'A circuit-board-themed page', 'Stock-photo corporate or abstract blue blobs'].map((t) => (
              <li key={t} className="flex items-start gap-3 rounded-2xl border border-shack/10 p-4">
                <span className="mt-0.5 font-mono text-[#B3261E]">✕</span>
                {t}
              </li>
            ))}
          </ul>
        </Section>

        <Section n="09" title="Plan">
          <div className="grid gap-4 lg:grid-cols-2">
            {PLAN.map((b) => (
              <div key={b.title} className="rounded-3xl border border-shack/10 p-6">
                <h3 className="text-2xl" style={{ fontFamily: 'var(--font-instrument)' }}>
                  {b.title}
                </h3>
                <ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-shack/80">
                  {b.items.map((i) => (
                    <li key={i} className="flex gap-3">
                      <span className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-volt" />
                      {i}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-3xl bg-navy p-6 text-flood">
            <h3 className="text-2xl" style={{ fontFamily: 'var(--font-instrument)' }}>
              Open items for you
            </h3>
            <ul className="mt-4 grid gap-3 text-[15px] leading-relaxed text-flood/85 sm:grid-cols-2">
              {OPEN.map((i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-2.5 h-1 w-1 shrink-0 rounded-full" style={{ background: HEX.gold }} />
                  {i}
                </li>
              ))}
            </ul>
          </div>
        </Section>
      </main>
    </div>
  )
}

function MaterialsBlock() {
  const narrow = useNarrow()
  return (
    <>
      <div className={`overflow-hidden rounded-3xl bg-navy ${narrow ? 'h-80' : 'h-56'}`}>
        <Materials grid={narrow} />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-9">
        {MATERIALS.map((m) => (
          <div key={m.name}>
            <p className="text-sm font-semibold leading-tight">{m.name}</p>
            <p className="text-xs text-shack/60">{m.note}</p>
          </div>
        ))}
      </div>
    </>
  )
}
