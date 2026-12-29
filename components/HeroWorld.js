import { useCallback, useEffect, useRef, useState } from 'react'
import Hero, { LINKS } from './Hero'
import { STOPS } from './world/data'

// The homepage hero IS the game: "Aadvik's Ride", a small island you ride a motorcycle around.
// Desktop: press W / an arrow key (or Ride) and the bike is yours, right here; Esc stops.
// Phones: Ride opens the island full screen with touch controls.
// Reduced motion or no WebGL: the plain hero (components/Hero.js) instead.

const START_KEYS = ['w', 'a', 'd', 'arrowup', 'arrowleft', 'arrowright']
const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']
const DRIVE_KEYS = [...MOVE_KEYS, ' ', 'shift', 'h', 'r', 'm']
const TOTAL = STOPS.length

const TOASTS = {
  goal: (e) => (e.count > 1 ? `Goal number ${e.count}! ¡Hala Madrid!` : 'GOAL! ¡Hala Madrid!'),
  skills: () => 'All the skills are down. They’re still true though.',
}

function webglOK() {
  try {
    const c = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch (e) {
    return false
  }
}

function SpeedPill({ stateRef }) {
  const ref = useRef(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      if (ref.current) ref.current.textContent = String(Math.round((stateRef.current?.speed || 0) * 3.6))
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [stateRef])
  return (
    <p className="rounded-full bg-ink/85 px-4 py-2 font-mono text-xs text-paper backdrop-blur">
      <span ref={ref} className="inline-block w-[3ch] text-right font-semibold text-lime">
        0
      </span>{' '}
      km/h
    </p>
  )
}

function Panel({ zone, echo, onGo, compact }) {
  const ext = (href) => !href.startsWith('mailto') && !href.startsWith('/') && !href.startsWith('#')
  return (
    <div className={`enter pointer-events-auto overflow-y-auto rounded-3xl border-2 border-ink bg-paper shadow-[6px_6px_0_#141414] ${compact ? 'max-h-[42svh] p-4' : 'max-h-full p-6'}`}>
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">{zone.kicker}</p>
      <h2 className={`mt-1.5 font-display font-extrabold leading-[1.05] tracking-tight ${compact ? 'text-xl' : 'text-[1.7rem]'}`}>{zone.title}</h2>
      {zone.sub && <p className="mt-1 text-sm font-semibold text-ink/70">{zone.sub}</p>}
      {zone.award && <p className="mt-2 inline-block rounded-full bg-lime px-3 py-1 font-mono text-[11px] font-semibold">★ {zone.award}</p>}
      {zone.blurb && <p className={`mt-3 leading-relaxed text-ink/85 ${compact ? 'line-clamp-3 text-[13px]' : 'text-[15px]'}`}>{zone.blurb}</p>}
      {zone.bullets && (
        <ul className={`mt-3 space-y-2 leading-relaxed text-ink/85 ${compact ? 'text-[13px]' : 'text-[15px]'}`}>
          {(compact ? zone.bullets.slice(0, 1) : zone.bullets).map((b) => (
            <li key={b} className="flex gap-2">
              <span aria-hidden="true" className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-signal" />
              {b}
            </li>
          ))}
        </ul>
      )}
      {zone.tags && !compact && (
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {zone.tags.map((t) => (
            <li key={t} className="rounded-full border border-ink/15 px-2.5 py-1 font-mono text-[11px]">
              {t}
            </li>
          ))}
        </ul>
      )}
      {zone.skills && (
        <div className={`mt-3 space-y-3 ${compact ? 'hidden' : ''}`}>
          {zone.skills.map((g) => (
            <div key={g.name}>
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">{g.name}</p>
              <p className="mt-0.5 text-sm leading-relaxed">{g.items.join(' · ')}</p>
            </div>
          ))}
        </div>
      )}
      {zone.id === 'echosafe' && echo ? (
        <p className="mt-3 rounded-xl bg-ink px-3 py-2.5 font-mono text-[12px] leading-5 text-paper">
          Heard by {echo.order.map((n, i) => (i ? ` → ${n} +${echo.delays[i].toFixed(1)}ms` : n)).join('')}
          <br />
          <span className="text-lime">Buzzing the {echo.nearest} motor</span>
        </p>
      ) : (
        zone.hint && <p className="mt-3 font-mono text-[12px] leading-5 text-signal">{zone.hint}</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {zone.anchor && (
          <button type="button" onClick={() => onGo(zone.anchor)} className="btn btn-solid min-h-[44px] px-5 text-sm">
            {zone.action || 'Open on the page'} <span aria-hidden="true">→</span>
          </button>
        )}
        {zone.links &&
          zone.links.map((l) => (
            <a key={l.label} href={l.href} {...(ext(l.href) || l.href.endsWith('.pdf') ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="btn btn-outline min-h-[44px] px-4 text-sm">
              {l.label}
            </a>
          ))}
      </div>
    </div>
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
  const [moved, setMoved] = useState(false)
  const [explored, setExplored] = useState(0)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const section = useRef(null)
  const stage = useRef(null)
  const apiRef = useRef(null)
  const stateRef = useRef({ speed: 0 })
  const inView = useRef(true)
  const pad = useRef(null)
  const toastTimer = useRef(0)
  const fontProbe = useRef(null)
  const monoProbe = useRef(null)

  const showToast = (text) => {
    setToast(text)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2600)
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
    const ric = window.requestIdleCallback || ((cb) => setTimeout(cb, 150))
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
              else if (e.type === 'visit') setExplored(e.count)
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
      { timeout: 1000 }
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
      if (window.scrollY > 0 && !full) window.scrollTo({ top: 0, behavior: 'smooth' })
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

  // the nav steps aside while riding
  useEffect(() => {
    if (riding) document.documentElement.dataset.riding = 'true'
    else delete document.documentElement.dataset.riding
    return () => {
      delete document.documentElement.dataset.riding
    }
  }, [riding])

  // keys only drive while the hero is mostly on screen; scrolling away stops the ride
  useEffect(() => {
    if (!section.current) return
    const io = new IntersectionObserver(
      ([e]) => {
        inView.current = e.intersectionRatio > 0.55
        if (!inView.current && apiRef.current) apiRef.current.setInput({ throttle: 0, steer: 0, boost: false })
        if (e.intersectionRatio < 0.3) stop()
      },
      { threshold: [0, 0.3, 0.55, 1] }
    )
    io.observe(section.current)
    return () => io.disconnect()
  }, [mode, stop])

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
        if (START_KEYS.includes(k)) {
          e.preventDefault()
          start(false)
          keys.add(k)
          apply()
          setMoved(true)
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
      if (MOVE_KEYS.includes(k)) setMoved(true)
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
      const el = document.querySelector(href)
      if (el) el.scrollIntoView({ behavior: 'smooth' })
      else window.location.hash = href
    }, 40)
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
    setMoved(true)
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
      className={`${expanded ? 'fixed inset-0 z-[70]' : 'relative h-[100svh] min-h-[600px]'} select-none overflow-hidden bg-[#FFE4BC]`}
      aria-label="Aadvik Mishra: an island you can ride a motorcycle around"
    >
      <span ref={fontProbe} aria-hidden="true" className="pointer-events-none absolute font-display opacity-0" />
      <span ref={monoProbe} aria-hidden="true" className="pointer-events-none absolute font-mono opacity-0" />
      <div ref={stage} className={`absolute inset-0 transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`} />

      {/* the intro card, until you start riding */}
      <div
        className={`absolute inset-x-0 bottom-0 p-3 transition-[opacity,transform] duration-500 sm:bottom-8 sm:left-8 sm:right-auto sm:p-0 ${
          riding ? 'pointer-events-none translate-y-6 opacity-0' : 'opacity-100'
        }`}
        aria-hidden={riding}
      >
        <div className="enter w-full rounded-[28px] border-2 border-ink bg-paper p-5 shadow-[6px_6px_0_#141414] sm:w-[440px] sm:p-7" style={{ '--d': '100ms' }}>
          <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
            <span className="inline-block h-2 w-2 rounded-full bg-[#2BB24C]" aria-hidden="true" />
            Open to full-time roles
          </p>
          <h1 translate="no" className="mt-2 font-display text-[2.6rem] font-extrabold leading-[0.95] tracking-[-0.035em] sm:text-[3.4rem]">
            Aadvik Mishra
          </h1>
          <p className="mt-3 text-[15px] leading-snug text-ink sm:text-lg">Computer engineer. I build the hardware, the firmware, and the software around it.</p>
          <p className="mt-2 hidden text-sm leading-relaxed text-ink/70 sm:block">This island is my portfolio. Hop on my bike and ride to my projects, my experience and a few things I love.</p>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button type="button" disabled={!ready} tabIndex={riding ? -1 : 0} onClick={() => start(!window.matchMedia('(pointer: fine)').matches)} className="btn btn-solid disabled:opacity-60">
              {ready ? (
                <>
                  Ride <kbd className="ml-1 hidden rounded-md border border-paper/40 px-1.5 font-mono text-[11px] [@media(pointer:fine)]:inline">W</kbd>
                </>
              ) : (
                'Loading the island…'
              )}
            </button>
            <a href="#about" tabIndex={riding ? -1 : 0} className="btn btn-outline">
              Skip to portfolio <span aria-hidden="true">↓</span>
            </a>
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold" aria-label="Find me online">
            {[...LINKS, { label: 'Résumé', href: '/AadvikMishra_Resume.pdf', external: true }].map((l) => (
              <li key={l.label}>
                <a href={l.href} tabIndex={riding ? -1 : 0} {...(l.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="link-draw">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* riding HUD */}
      {riding && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3 sm:p-5">
            <p className="rounded-full bg-paper/90 px-4 py-2 font-mono text-xs shadow-[3px_3px_0_#141414] backdrop-blur">
              <b className="font-display text-sm">Aadvik’s Ride</b>
              <span className="ml-2 text-muted">
                explored {explored}/{TOTAL}
              </span>
            </p>
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-pressed={muted}
                aria-label={muted ? 'Unmute sound' : 'Mute sound'}
                className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-ink bg-paper transition-transform hover:-translate-y-0.5"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
                  {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />}
                </svg>
              </button>
              <button type="button" onClick={stop} className="inline-flex h-11 items-center gap-2 rounded-full border-2 border-ink bg-ink px-4 text-sm font-semibold text-paper transition-transform hover:-translate-y-0.5">
                {expanded ? 'Exit' : 'Stop'} <kbd className="hidden font-mono text-[11px] opacity-60 [@media(pointer:fine)]:inline">Esc</kbd>
              </button>
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-0 top-16 flex justify-center px-4 sm:top-20" aria-live="polite">
            {toast && <p className="enter rounded-full border-2 border-ink bg-lime px-5 py-2 text-center font-display text-lg font-extrabold shadow-[4px_4px_0_#141414]">{toast}</p>}
          </div>

          {/* controls hint (desktop), fades once you've moved */}
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-6 hidden justify-center transition-opacity duration-700 [@media(pointer:fine)]:flex ${moved && zone ? 'opacity-0' : moved ? 'opacity-60' : 'opacity-100'}`}
          >
            <p className="rounded-full bg-ink/85 px-5 py-2.5 font-mono text-xs text-paper backdrop-blur">
              <b className="text-lime">W A S D</b> ride · <b className="text-lime">Shift</b> boost · <b className="text-lime">Space</b> jump · <b className="text-lime">H</b> horn · <b className="text-lime">R</b> reset
            </p>
          </div>
          <div className={`pointer-events-none absolute left-5 hidden sm:block ${expanded ? 'top-20' : 'bottom-6'}`}>
            <SpeedPill stateRef={stateRef} />
          </div>

          {/* the stop you're at */}
          {zone &&
            (expanded ? (
              <div className="pointer-events-none absolute inset-x-3 top-[64px]" aria-live="polite">
                <Panel zone={zone} echo={echo} onGo={go} compact />
              </div>
            ) : (
              <div className="pointer-events-none absolute bottom-6 right-5 top-20 flex w-[380px] max-w-[calc(100%-2.5rem)] items-start sm:right-6" aria-live="polite">
                <Panel key={zone.id} zone={zone} echo={echo} onGo={go} />
              </div>
            ))}

          {expanded && (
            <>
              <div
                ref={pad}
                aria-hidden="true"
                className="absolute bottom-6 left-5 h-32 w-32 touch-none rounded-full border-2 border-ink/40 bg-paper/40 backdrop-blur-sm"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  padMove(e)
                }}
                onPointerMove={(e) => e.buttons && padMove(e)}
                onPointerUp={padEnd}
                onPointerCancel={padEnd}
              >
                <span className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full border-2 border-ink bg-signal" style={{ transform: `translate(calc(-50% + ${knob.x * 36}px), calc(-50% + ${knob.y * 36}px))` }} />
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
