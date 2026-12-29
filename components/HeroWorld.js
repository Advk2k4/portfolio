import { useCallback, useEffect, useRef, useState } from 'react'
import Hero, { LINKS } from './Hero'
import { EDGE, ROADS, PLACES, BILLBOARDS, ARCHES, PITCH } from './world/data'

// The homepage hero IS the game: a low-poly world you ride a motorcycle through.
// Desktop: press W/A/S/D or an arrow key (or "Ride") and the bike is yours, right here.
// Phones: "Ride" opens the world full screen with touch controls.
// Reduced motion or no WebGL: the plain hero (components/Hero.js) instead.

const START_KEYS = ['w', 'a', 'd', 'arrowup', 'arrowleft', 'arrowright']
const DRIVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift', 'h', 'r', 'm']

const TOASTS = {
  goal: (e) => (e.count > 1 ? `GOAL ×${e.count}! ¡Hala Madrid!` : 'GOAL! ¡Hala Madrid!'),
  skills: () => 'Every skill knocked over. They’re all still true.',
}

function webglOK() {
  try {
    const c = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch (e) {
    return false
  }
}

function Minimap({ stateRef }) {
  const ref = useRef(null)
  useEffect(() => {
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const cv = ref.current
      const s = stateRef.current
      if (!cv || !s) return
      const g = cv.getContext('2d')
      const n = cv.width
      const span = (EDGE + 4) * 2
      const k = n / span
      const X = (x) => (x + span / 2) * k
      const Y = (z) => (z + span / 2) * k
      g.clearRect(0, 0, n, n)
      g.fillStyle = '#86B84C'
      g.beginPath()
      g.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = '#3A3C42'
      g.lineWidth = 6 * k
      g.lineCap = 'round'
      for (const line of ROADS) {
        g.beginPath()
        line.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))))
        g.stroke()
      }
      g.fillStyle = '#5BB250'
      g.fillRect(X(PITCH.x - PITCH.hl), Y(PITCH.z - PITCH.hw), PITCH.hl * 2 * k, PITCH.hw * 2 * k)
      for (const p of PLACES) {
        if (!p.r) continue
        g.fillStyle = p.id === 'pass' ? '#A39985' : p.color
        g.strokeStyle = '#141414'
        g.lineWidth = 2
        g.beginPath()
        g.arc(X(p.x), Y(p.z), 5, 0, Math.PI * 2)
        g.fill()
        g.stroke()
      }
      g.fillStyle = '#F5F1E8'
      for (const b of BILLBOARDS) g.fillRect(X(b.x) - 2, Y(b.z) - 2, 4, 4)
      g.fillStyle = '#141414'
      for (const a of ARCHES) g.fillRect(X(a.x) - 5, Y(a.z) - 1.5, 10, 3)
      g.save()
      g.translate(X(s.x), Y(s.z))
      g.rotate(-s.heading)
      g.fillStyle = '#FF5B23'
      g.strokeStyle = '#ffffff'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(0, -10)
      g.lineTo(7, 8)
      g.lineTo(-7, 8)
      g.closePath()
      g.fill()
      g.stroke()
      g.restore()
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [stateRef])
  return <canvas ref={ref} width={300} height={300} aria-hidden="true" className="h-[110px] w-[110px] rounded-full border-2 border-ink shadow-[3px_3px_0_#141414] sm:h-[140px] sm:w-[140px]" />
}

// A classic round speedometer, like the one on the bike
function Speedo({ stateRef }) {
  const needle = useRef(null)
  const digits = useRef(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const kmh = Math.round((stateRef.current?.speed || 0) * 3.6)
      if (needle.current) needle.current.setAttribute('transform', `rotate(${-120 + Math.min(1, kmh / 100) * 240} 60 60)`)
      if (digits.current) digits.current.textContent = String(kmh)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [stateRef])
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className="h-[110px] w-[110px] drop-shadow-[3px_3px_0_#141414] sm:h-[140px] sm:w-[140px]">
      <circle cx="60" cy="60" r="57" fill="#D9DCE1" stroke="#141414" strokeWidth="3" />
      <circle cx="60" cy="60" r="49" fill="#F5F1E8" />
      {Array.from({ length: 11 }, (_, i) => {
        const a = ((-120 + i * 24 - 90) * Math.PI) / 180
        return (
          <g key={i}>
            <line x1={60 + Math.cos(a) * 40} y1={60 + Math.sin(a) * 40} x2={60 + Math.cos(a) * 47} y2={60 + Math.sin(a) * 47} stroke="#141414" strokeWidth={i % 2 ? 1.5 : 3} />
            {i % 2 === 0 && (
              <text x={60 + Math.cos(a) * 31} y={60 + Math.sin(a) * 31 + 3} textAnchor="middle" fontSize="8" fontWeight="700" fill="#141414">
                {i * 10}
              </text>
            )}
          </g>
        )
      })}
      <text x="60" y="84" textAnchor="middle" fontSize="13" fontWeight="800" fill="#141414" ref={digits}>
        0
      </text>
      <text x="60" y="94" textAnchor="middle" fontSize="6" fill="#5C574F">
        KM/H
      </text>
      <line ref={needle} x1="60" y1="60" x2="60" y2="19" stroke="#FF5B23" strokeWidth="3" strokeLinecap="round" transform="rotate(-120 60 60)" />
      <circle cx="60" cy="60" r="5" fill="#141414" />
    </svg>
  )
}

export default function HeroWorld() {
  const [mode, setMode] = useState('pending') // pending | 3d | 2d
  const [ready, setReady] = useState(false)
  const [riding, setRiding] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [zone, setZone] = useState(null)
  const [toast, setToast] = useState(null)
  const [echo, setEcho] = useState(null)
  const [muted, setMuted] = useState(false)
  const [help, setHelp] = useState(true)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const section = useRef(null)
  const stage = useRef(null)
  const apiRef = useRef(null)
  const stateRef = useRef({ x: 0, z: 4, heading: 0, speed: 0 })
  const inView = useRef(true)
  const pad = useRef(null)
  const toastTimer = useRef(0)
  const fontProbe = useRef(null)
  const monoProbe = useRef(null)

  const showToast = (text) => {
    setToast(text)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2800)
  }

  // decide 2D vs 3D, then build the world when the browser is idle
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce || !webglOK()) {
      setMode('2d')
      return
    }
    setMode('3d')
    let cancelled = false
    const ric = window.requestIdleCallback || ((cb) => setTimeout(cb, 200))
    const id = ric(
      async () => {
        const { createWorld } = await import('./world/createWorld')
        await document.fonts.ready
        if (cancelled || !stage.current) return
        try {
          const api = createWorld(stage.current, {
            fonts: {
              display: getComputedStyle(fontProbe.current).fontFamily,
              mono: getComputedStyle(monoProbe.current).fontFamily,
              sans: getComputedStyle(section.current).fontFamily,
            },
            onZone: (z) => {
              setZone(z)
              if (!z || z.id !== 'echosafe') setEcho(null)
            },
            onEvent: (e) => {
              if (e.type === 'echo') setEcho(e)
              else if (TOASTS[e.type]) showToast(TOASTS[e.type](e))
            },
            onState: (s) => {
              stateRef.current = s
            },
          })
          apiRef.current = api
          if (/[?&]debug\b/.test(window.location.search)) window.__world = api
          setReady(true)
        } catch (e) {
          setMode('2d')
        }
      },
      { timeout: 1200 }
    )
    return () => {
      cancelled = true
      if (window.cancelIdleCallback) window.cancelIdleCallback(id)
      clearTimeout(toastTimer.current)
      apiRef.current && apiRef.current.dispose()
      apiRef.current = null
    }
  }, [])

  const start = useCallback(
    (full) => {
      const api = apiRef.current
      if (!api) return
      api.startAudio()
      api.setMuted(muted)
      api.setActive(true)
      setRiding(true)
      if (full) setExpanded(true)
    },
    [muted]
  )
  const stop = useCallback(() => {
    apiRef.current && apiRef.current.setActive(false)
    setRiding(false)
    setExpanded(false)
    setZone(null)
  }, [])

  useEffect(() => {
    apiRef.current && apiRef.current.setMuted(muted)
  }, [muted])

  // track whether the hero is on screen (keys only drive while it is)
  useEffect(() => {
    if (!section.current) return
    const io = new IntersectionObserver(([e]) => {
      inView.current = e.intersectionRatio > 0.5
      if (!inView.current && apiRef.current) apiRef.current.setInput({ throttle: 0, steer: 0, boost: false })
    }, { threshold: [0, 0.5, 1] })
    io.observe(section.current)
    return () => io.disconnect()
  }, [mode])

  // keyboard
  useEffect(() => {
    if (mode !== '3d' || !ready) return
    const keys = new Set()
    const apply = () => {
      const has = (...k) => k.some((x) => keys.has(x))
      apiRef.current &&
        apiRef.current.setInput({
          throttle: (has('arrowup', 'w') ? 1 : 0) - (has('arrowdown', 's') ? 1 : 0),
          steer: (has('arrowright', 'd') ? 1 : 0) - (has('arrowleft', 'a') ? 1 : 0),
          boost: has('shift'),
        })
    }
    const onDown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      const k = e.key.toLowerCase()
      if (!inView.current && !expanded) return
      if (!riding) {
        if (START_KEYS.includes(k) && window.scrollY < window.innerHeight * 0.5) {
          e.preventDefault()
          start(false)
          keys.add(k)
          apply()
        }
        return
      }
      if (k === 'escape') return stop()
      if (!DRIVE_KEYS.includes(k)) return
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault()
      if (!e.repeat) {
        if (k === ' ') apiRef.current.jump()
        if (k === 'h') apiRef.current.horn()
        if (k === 'r') apiRef.current.reset()
        if (k === 'm') setMuted((m) => !m)
      }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) setHelp(false)
      keys.add(k)
      apply()
    }
    const onUp = (e) => {
      keys.delete(e.key.toLowerCase())
      apply()
    }
    const onBlur = () => {
      keys.clear()
      apply()
    }
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [mode, ready, riding, expanded, start, stop])

  // full screen on phones: lock page scroll
  useEffect(() => {
    if (!expanded) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [expanded])

  const go = (href) => {
    stop()
    setTimeout(() => {
      window.location.hash = href
    }, 30)
  }

  // touch joystick
  const padMove = (e) => {
    const r = pad.current.getBoundingClientRect()
    const R = r.width / 2
    let x = (e.clientX - (r.left + R)) / R
    let y = (e.clientY - (r.top + R)) / R
    const m = Math.hypot(x, y)
    if (m > 1) {
      x /= m
      y /= m
    }
    setKnob({ x, y })
    setHelp(false)
    apiRef.current && apiRef.current.setInput({ throttle: Math.abs(y) < 0.2 ? 0 : -Math.sign(y), steer: Math.abs(x) < 0.2 ? 0 : x })
  }
  const padEnd = () => {
    setKnob({ x: 0, y: 0 })
    apiRef.current && apiRef.current.setInput({ throttle: 0, steer: 0 })
  }
  const touchBtn = 'flex h-16 w-16 select-none items-center justify-center rounded-full border-2 border-ink font-mono text-xs font-bold shadow-[3px_3px_0_#141414] active:translate-y-0.5'

  if (mode === '2d') {
    return (
      <section id="home" ref={section}>
        <Hero />
      </section>
    )
  }

  return (
    <section
      id="home"
      ref={section}
      className={`${expanded ? 'fixed inset-0 z-[70]' : 'relative h-[100svh] min-h-[560px]'} select-none overflow-hidden bg-[#9CCBEF]`}
      aria-label="Aadvik Mishra: an interactive world you can ride a motorcycle through"
    >
      <span ref={fontProbe} aria-hidden="true" className="pointer-events-none absolute font-display opacity-0" />
      <span ref={monoProbe} aria-hidden="true" className="pointer-events-none absolute font-mono opacity-0" />
      <div ref={stage} className={`absolute inset-0 transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`} />

      {/* intro over the world, until you start riding */}
      {!riding && (
        <div className="absolute inset-0 flex flex-col">
          <div className="pointer-events-none absolute inset-y-0 left-0 w-full bg-gradient-to-r from-paper/85 via-paper/40 to-transparent md:w-[62%]" />
          <div className="wrap relative flex flex-1 flex-col justify-center pt-20">
            <p className="enter chip mb-6 w-fit border-ink bg-paper" style={{ '--d': '0ms' }}>
              <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[#2BB24C]" aria-hidden="true" />
              Open to full-time roles
            </p>
            <h1 translate="no" className="enter font-display text-[clamp(3.6rem,15vw,8rem)] font-extrabold leading-[0.86] tracking-[-0.04em]" style={{ '--d': '80ms' }}>
              Aadvik
              <br />
              Mishra
            </h1>
            <p className="enter mt-5 max-w-md text-xl leading-snug text-ink sm:text-2xl" style={{ '--d': '160ms' }}>
              Computer engineer. I build the hardware, the firmware, and the software around it.
            </p>
            <p className="enter mt-3 max-w-md text-base text-ink/75" style={{ '--d': '200ms' }}>
              This is my world. Hop on my bike and ride to my projects, my experience, and a football pitch.
            </p>
            <div className="enter mt-7 flex flex-wrap items-center gap-3" style={{ '--d': '240ms' }}>
              <button
                type="button"
                disabled={!ready}
                onClick={() => start(!window.matchMedia('(pointer: fine)').matches)}
                className="btn btn-solid disabled:opacity-60"
              >
                <span aria-hidden="true">🏍️</span> {ready ? 'Ride' : 'Loading the world…'}
              </button>
              <a href="#about" className="btn btn-outline bg-paper/80">
                Skip to the portfolio <span aria-hidden="true">↓</span>
              </a>
            </div>
            <p className="enter mt-4 hidden font-mono text-xs text-ink/70 [@media(pointer:fine)]:block" style={{ '--d': '300ms' }}>
              or just press W or an arrow key
            </p>
            <ul className="enter mt-5 flex flex-wrap gap-2" style={{ '--d': '320ms' }} aria-label="Find me online">
              {LINKS.map((l) => (
                <li key={l.label}>
                  <a
                    href={l.href}
                    {...(l.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-ink/15 bg-paper/90 px-4 text-sm font-semibold text-ink transition-[transform,background-color] duration-150 hover:-translate-y-0.5 hover:bg-ink hover:text-paper"
                  >
                    {l.label}
                    {l.external && <span aria-hidden="true">↗</span>}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* riding HUD */}
      {riding && (
        <>
          <div className={`pointer-events-none absolute inset-x-0 flex items-start justify-between gap-3 px-3 sm:px-5 ${expanded ? 'top-3' : 'top-20'}`}>
            <div className="pointer-events-auto rounded-2xl border-2 border-ink bg-paper px-3 py-2 shadow-[4px_4px_0_#141414] sm:px-4 sm:py-3">
              <p className="font-display text-base font-extrabold leading-tight sm:text-lg">Aadvik’s Ride</p>
              <button type="button" onClick={() => setHelp((h) => !h)} className="font-mono text-[11px] text-muted underline-offset-2 hover:underline">
                {help ? 'hide controls' : 'show controls'}
              </button>
              {help && (
                <ul className="mt-2 hidden space-y-0.5 font-mono text-[11px] leading-5 text-ink/80 [@media(pointer:fine)]:block">
                  <li>
                    <b>W A S D / arrows</b> ride
                  </li>
                  <li>
                    <b>Shift</b> boost (wheelie!) · <b>Space</b> jump
                  </li>
                  <li>
                    <b>H</b> horn · <b>R</b> reset · <b>M</b> mute
                  </li>
                  <li>
                    <b>Esc</b> stop riding · scroll for the portfolio
                  </li>
                </ul>
              )}
            </div>
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-pressed={muted}
                aria-label={muted ? 'Unmute sound' : 'Mute sound'}
                className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-ink bg-paper text-lg transition-transform hover:-translate-y-0.5"
              >
                <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
              </button>
              <button type="button" onClick={stop} className="inline-flex h-12 items-center gap-2 rounded-full border-2 border-ink bg-ink px-5 font-semibold text-paper transition-transform hover:-translate-y-0.5">
                {expanded ? 'Exit' : 'Stop riding'} <span aria-hidden="true">✕</span>
              </button>
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-0 top-36 flex justify-center px-4 sm:top-40" aria-live="polite">
            {toast && <p className="enter rounded-full border-2 border-ink bg-lime px-5 py-2 text-center font-display text-lg font-extrabold shadow-[4px_4px_0_#141414]">{toast}</p>}
          </div>

          <div className={`pointer-events-none absolute items-end gap-2 ${expanded ? 'right-3 top-20' : 'bottom-5 right-5'} ${expanded && zone ? 'hidden sm:flex' : 'flex'}`}>
            <div className="hidden sm:block">
              <Speedo stateRef={stateRef} />
            </div>
            <Minimap stateRef={stateRef} />
          </div>

          <div className={`pointer-events-none absolute inset-x-0 flex justify-center p-3 sm:justify-start sm:p-5 ${expanded ? 'top-[72px] sm:bottom-0 sm:top-auto' : 'bottom-0'}`} aria-live="polite">
            {zone && (
              <div className="enter pointer-events-auto w-full max-w-md rounded-2xl border-2 border-ink bg-paper p-3 text-[13px] shadow-[5px_5px_0_#FF5B23] sm:p-5 sm:text-base">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">{zone.kicker}</p>
                <p className="mt-1 font-display text-lg font-extrabold leading-tight sm:text-2xl">{zone.title}</p>
                {zone.blurb && <p className="mt-2 hidden text-sm leading-relaxed text-ink/80 sm:block">{zone.blurb}</p>}
                {zone.id === 'echosafe' && echo ? (
                  <p className="mt-2 rounded-lg bg-ink px-3 py-2 font-mono text-[11px] text-paper sm:text-[12px]">
                    heard by {echo.order.map((n, i) => (i ? ` → ${n} +${echo.delays[i].toFixed(1)}ms` : n)).join('')}
                    <br />
                    <span className="text-signal">buzz the {echo.nearest} motor</span>
                  </p>
                ) : (
                  zone.hint && <p className="mt-1.5 font-mono text-[11px] text-muted sm:mt-2 sm:text-[12px]">{zone.hint}</p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {zone.anchor && (
                    <button type="button" onClick={() => go(zone.anchor)} className="btn btn-solid min-h-[44px] px-4 text-sm">
                      {zone.action || 'Open on the site'} <span aria-hidden="true">→</span>
                    </button>
                  )}
                  {zone.links &&
                    zone.links.map((l) => (
                      <a key={l.label} href={l.href} target={l.href.startsWith('mailto') ? undefined : '_blank'} rel="noopener noreferrer" className="btn btn-outline min-h-[44px] px-4 text-sm">
                        {l.label}
                      </a>
                    ))}
                </div>
              </div>
            )}
          </div>

          {expanded && (
            <>
              <div
                ref={pad}
                aria-hidden="true"
                className="absolute bottom-6 left-5 h-32 w-32 touch-none rounded-full border-2 border-ink/40 bg-paper/40"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  padMove(e)
                }}
                onPointerMove={(e) => e.buttons && padMove(e)}
                onPointerUp={padEnd}
                onPointerCancel={padEnd}
              >
                <span
                  className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full border-2 border-ink bg-signal"
                  style={{ transform: `translate(calc(-50% + ${knob.x * 36}px), calc(-50% + ${knob.y * 36}px))` }}
                />
              </div>
              <div className="absolute bottom-6 right-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  className={`${touchBtn} col-span-2 mx-auto bg-lime`}
                  onPointerDown={() => apiRef.current && apiRef.current.setInput({ boost: true })}
                  onPointerUp={() => apiRef.current && apiRef.current.setInput({ boost: false })}
                  onPointerLeave={() => apiRef.current && apiRef.current.setInput({ boost: false })}
                >
                  BOOST
                </button>
                <button type="button" className={`${touchBtn} bg-paper`} onClick={() => apiRef.current && apiRef.current.jump()}>
                  JUMP
                </button>
                <button type="button" className={`${touchBtn} bg-signal`} onClick={() => apiRef.current && apiRef.current.horn()}>
                  HORN
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}
