// Hero + the Night Ride Lab stage. The page is ordinary HTML; the stage is a sticky, rounded frame
// that the camera rides through as you scroll (native scroll, no hijacking, no snapping).
// The 3D chunk loads after first paint. Without WebGL, in plain view or before the canvas is
// ready, the stop cards and the road line still follow scroll, so nothing is lost.

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState } from 'react'
import { STOPS } from '../../lib/stops'
import usePlainView from '../../lib/usePlainView'
import { PIT_IDS, openCase } from '../../lib/caseStudies'
import { projects } from '../../lib/projects'

const StageCanvas = dynamic(() => import('./StageCanvas'), { ssr: false })

const N = STOPS.length
const ECHO = STOPS.findIndex((s) => s.id === 'echosafe')
const LEG_SVH = 70 // scroll length of each leg between stops
const TOP = 80 // where the stage sticks (just under the nav)

function useNarrow() {
  const [n, setN] = useState(false)
  useEffect(() => {
    const m = window.matchMedia('(max-width: 767px)')
    const f = () => setN(m.matches)
    f()
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return n
}

function Hero({ onRide }) {
  return (
    <section id="home" className="wrap pb-8 pt-28 sm:pb-12 sm:pt-36">
      <p className="enter kicker text-muted" style={{ '--d': '0ms' }}>
        Embedded systems · Firmware · Hardware
      </p>
      <div className="mt-6 grid items-end gap-8 lg:grid-cols-[1.35fr_1fr]">
        <h1 className="enter font-display text-[clamp(4rem,13vw,11rem)] leading-[0.86] tracking-[-0.025em]" style={{ '--d': '60ms' }}>
          Aadvik Mishra
        </h1>
        <div className="enter pb-2 lg:pb-5" style={{ '--d': '140ms' }}>
          <p className="max-w-md text-xl leading-snug text-ink/80">
            Embedded engineer. I build devices from the board up: firmware, PCBs and the model that runs on them.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#work" className="btn btn-solid">
              View projects
            </a>
            <a href="/AadvikMishra_Resume.pdf" target="_blank" rel="noopener noreferrer" className="btn btn-outline">
              Resume
            </a>
          </div>
          {/* space is always reserved, so the button appearing after load does not shift the page */}
          <div className="mt-5 h-[44px]">
            {onRide && (
              <button type="button" onClick={onRide} className="link-draw inline-flex min-h-[44px] items-center gap-2 text-[15px] font-semibold text-volt-ink">
                Or ride the site <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
          <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.16em] text-muted">B.S. Computer Engineering · UMass Amherst ’26</p>
        </div>
      </div>
    </section>
  )
}

// The loader is an honest speedometer: the needle only moves when something real happens.
// 1 = the 3D code is on its way, 2 = it has arrived and the world is being built, 3 = first frame.
const GAUGE = ['Idle', 'Loading the 3D code', 'Building the world', 'Ready']

function Poster({ off, step, hide }) {
  const a = -120 + (Math.min(step, 3) / 3) * 240 // needle angle
  return (
    <div
      aria-hidden={hide ? 'true' : undefined}
      className={`absolute inset-0 z-[5] bg-[radial-gradient(120%_80%_at_20%_0%,#2A2440_0%,#0B1026_55%)] transition-opacity duration-700 ${hide ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
    >
      {off ? (
        <p className="absolute right-5 top-14 font-mono text-[10px] uppercase tracking-[0.2em] text-flood/60 sm:right-8 sm:top-16">3D is off on this device · the tour still works</p>
      ) : (
        <div className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 text-center">
          <svg viewBox="-60 -60 120 80" className="mx-auto w-40 sm:w-52" aria-hidden="true">
            <path d="M -48.5 28 A 56 56 0 1 1 48.5 28" fill="none" stroke="rgba(255,243,214,0.2)" strokeWidth="1.5" />
            {Array.from({ length: 13 }, (_, i) => {
              const t = ((-120 + i * 20) * Math.PI) / 180
              const r0 = i % 3 ? 50 : 46
              return <line key={i} x1={Math.sin(t) * r0} y1={-Math.cos(t) * r0} x2={Math.sin(t) * 54} y2={-Math.cos(t) * 54} stroke="rgba(255,243,214,0.55)" strokeWidth={i % 3 ? 1 : 1.6} />
            })}
            <g style={{ transform: `rotate(${a}deg)`, transition: 'transform 0.9s cubic-bezier(0.65, 0, 0.25, 1)' }}>
              <line x1="0" y1="6" x2="0" y2="-44" stroke="#2F6BFF" strokeWidth="2" strokeLinecap="round" />
            </g>
            <circle r="4" fill="#FFF3D6" />
          </svg>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.22em] text-flood">Warming up the engine</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-flood/55" aria-live="polite">{GAUGE[Math.min(step, 3)]}</p>
        </div>
      )}
    </div>
  )
}

function StopCard({ s, i, active }) {
  const on = i === active
  return (
    <li
      aria-current={on ? 'step' : undefined}
      className={`absolute bottom-4 left-4 right-4 z-10 transition-[opacity,transform] duration-700 sm:bottom-6 sm:left-6 sm:right-auto sm:w-[25rem] ${
        on ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'
      }`}
      style={{ transitionTimingFunction: 'cubic-bezier(0.65, 0, 0.25, 1)' }}
    >
      <div className="rounded-2xl bg-paper/95 p-4 text-ink shadow-[0_20px_60px_rgba(0,0,0,0.35)] backdrop-blur sm:p-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
          <span className="text-volt-ink">{s.n}</span> {s.name}
          <span className="hidden sm:inline"> · {s.meta}</span>
        </p>
        <h2 className="mt-1.5 font-display text-[24px] leading-[1.05] sm:mt-2 sm:text-[32px]">{s.title}</h2>
        <p className="mt-1.5 text-[14px] leading-snug text-ink/75 sm:mt-2 sm:text-[15px] sm:leading-relaxed">{s.body}</p>
        {s.id === 'pits' && (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {PIT_IDS.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  tabIndex={on ? 0 : -1}
                  onClick={(e) => openCase(id, e.clientX || null, e.clientY || null)}
                  className="inline-flex min-h-[36px] items-center rounded-full border border-ink/15 px-3 text-[13px] font-semibold hover:border-volt hover:text-volt-ink"
                >
                  {projects.find((p) => p.id === id).title}
                </button>
              </li>
            ))}
          </ul>
        )}
        <a href={s.href} tabIndex={on ? 0 : -1} className="mt-1 inline-flex min-h-[44px] items-center gap-2 font-semibold text-volt-ink sm:mt-3">
          {s.cta} <span aria-hidden="true">→</span>
        </a>
      </div>
    </li>
  )
}

// what a ride-point key is called on screen
function nearName(k) {
  if (!k) return ''
  if (k.startsWith('pit:')) {
    const p = projects.find((x) => x.id === k.slice(4))
    return p ? p.title : ''
  }
  const s = STOPS.find((x) => x.id === k)
  return s ? s.name : ''
}

function Joystick({ drive }) {
  const knob = useRef(null)
  const dragging = useRef(null)
  const set = (dx, dy) => {
    const R = drive.current.ride
    if (R) {
      R.steer = Math.max(-1, Math.min(1, dx / 44))
      R.throttle = Math.max(-1, Math.min(1, -dy / 44))
    }
    if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`
  }
  const move = (e) => {
    if (dragging.current !== e.pointerId) return
    const r = e.currentTarget.getBoundingClientRect()
    let dx = e.clientX - (r.left + r.width / 2)
    let dy = e.clientY - (r.top + r.height / 2)
    const m = Math.hypot(dx, dy)
    if (m > 44) {
      dx = (dx / m) * 44
      dy = (dy / m) * 44
    }
    set(dx, dy)
  }
  return (
    <div
      aria-hidden="true"
      onPointerDown={(e) => {
        dragging.current = e.pointerId
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch (_) {
          // capture is a nicety; the drag still works without it
        }
        move(e)
      }}
      onPointerMove={move}
      onPointerUp={() => ((dragging.current = null), set(0, 0))}
      onPointerCancel={() => ((dragging.current = null), set(0, 0))}
      className="absolute bottom-6 right-6 z-20 flex h-32 w-32 touch-none items-center justify-center rounded-full border border-flood/25 bg-navy/50 backdrop-blur"
    >
      <div ref={knob} className="h-12 w-12 rounded-full bg-flood/85 shadow-[0_6px_20px_rgba(0,0,0,0.4)]" />
    </div>
  )
}

function RideHUD({ drive, near, exitBtn, speedEl, onExit, onOpen, narrow }) {
  const [touch, setTouch] = useState(false)
  useEffect(() => {
    setTouch(window.matchMedia('(pointer: coarse)').matches)
  }, [])
  const name = nearName(near)
  return (
    <>
      <div className="absolute left-5 right-5 top-5 z-20 flex items-start justify-between gap-4 sm:left-8 sm:right-8 sm:top-7">
        <div className="text-flood">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em]">Ride mode</p>
          {!touch && (
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-flood/60">
              W / ↑ throttle · S / ↓ brake · A D / ← → lane · Enter open · Esc exit
            </p>
          )}
          <div className="mt-3 h-px w-40 bg-flood/20" aria-hidden="true">
            <div ref={speedEl} className="h-px w-full origin-left scale-x-0 bg-volt" />
          </div>
        </div>
        <button
          ref={exitBtn}
          type="button"
          onClick={onExit}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-paper px-5 text-sm font-semibold text-ink hover:bg-cream"
        >
          Exit ride <span aria-hidden="true">✕</span>
        </button>
      </div>

      <div aria-live="polite" className="sr-only">
        {name ? `${name} is nearby. Press Enter to open it.` : ''}
      </div>
      <div
        className={`absolute bottom-6 left-1/2 z-20 -translate-x-1/2 transition-[opacity,transform] duration-500 ${name ? 'opacity-100' : 'pointer-events-none translate-y-2 opacity-0'} ${narrow ? 'bottom-44' : ''}`}
        style={{ transitionTimingFunction: 'cubic-bezier(0.65, 0, 0.25, 1)' }}
      >
        <button
          type="button"
          tabIndex={name ? 0 : -1}
          onClick={onOpen}
          className="flex min-h-[48px] items-center gap-3 whitespace-nowrap rounded-full bg-paper py-2 pl-5 pr-2 text-ink shadow-[0_20px_60px_rgba(0,0,0,0.35)]"
        >
          <span className="font-display text-[22px] leading-none">{name}</span>
          <span className="rounded-full bg-ink px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-paper">{touch ? 'Open' : 'Enter'}</span>
        </button>
      </div>
      {touch && <Joystick drive={drive} />}
    </>
  )
}

export default function Journey() {
  const [plain] = usePlainView()
  const narrow = useNarrow()
  const wrap = useRef(null)
  const stage = useRef(null)
  const fill = useRef(null)
  const trigger = useRef(null)
  const activeRef = useRef(0)
  const [active, setActive] = useState(0)
  const [live, setLive] = useState(false)
  const [noGL, setNoGL] = useState(false)
  const [step, setStep] = useState(0)
  const onStep = useCallback((n) => setStep((s) => Math.max(s, n)), [])
  const drive = useRef({ target: 0, px: 0, py: 0, reduced: false, invalidate: null, onPose: null, ride: null })
  const [ride, setRide] = useState(false)
  const [near, setNear] = useState(null)
  const savedY = useRef(0)
  const exitBtn = useRef(null)
  const rideOpener = useRef(null)
  const speedEl = useRef(null)

  const startRide = useCallback(() => {
    savedY.current = window.scrollY
    rideOpener.current = document.activeElement
    drive.current.ride = {
      on: true,
      throttle: 0,
      steer: 0,
      onNear: (k) => {
        setNear(k)
        if (stage.current) stage.current.dataset.echo = k === 'echosafe' ? '1' : '0'
      },
      onSpeed: (f) => {
        if (speedEl.current) speedEl.current.style.transform = `scaleX(${Math.abs(f)})`
      },
    }
    setNear(null)
    setRide(true)
    document.documentElement.style.overflow = 'hidden'
    if (drive.current.invalidate) drive.current.invalidate()
  }, [])

  const endRide = useCallback((then) => {
    const R = drive.current.ride
    if (R) R.on = false
    setRide(false)
    setNear(null)
    document.documentElement.style.overflow = ''
    window.scrollTo(0, savedY.current)
    if (drive.current.invalidate) drive.current.invalidate()
    if (typeof then === 'string') {
      requestAnimationFrame(() => {
        const el = document.querySelector(then)
        if (el) el.scrollIntoView({ behavior: 'auto' })
      })
    } else if (rideOpener.current && rideOpener.current.focus) {
      rideOpener.current.focus({ preventScroll: true })
    }
  }, [])

  // open whatever is nearby: a pit sign opens its case study, any other stop takes you to its section
  const openNear = useCallback(
    (e) => {
      if (!near) return
      if (near.startsWith('pit:')) {
        const R = drive.current.ride
        if (R) R.throttle = 0
        openCase(near.slice(4), e && e.clientX ? e.clientX : null, e && e.clientY ? e.clientY : null)
        return
      }
      const s = STOPS.find((x) => x.id === near)
      if (s) endRide(s.href)
    },
    [near, endRide]
  )

  // keyboard while riding (ignored while a case study is open)
  useEffect(() => {
    if (!ride) return undefined
    exitBtn.current && exitBtn.current.focus({ preventScroll: true })
    const held = new Set()
    const apply = () => {
      const R = drive.current.ride
      if (!R) return
      const up = held.has('w') || held.has('arrowup')
      const down = held.has('s') || held.has('arrowdown')
      const left = held.has('a') || held.has('arrowleft')
      const right = held.has('d') || held.has('arrowright')
      R.throttle = (up ? 1 : 0) - (down ? 1 : 0)
      R.steer = (right ? 1 : 0) - (left ? 1 : 0)
    }
    const keys = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']
    const down = (e) => {
      if (document.querySelector('[role=dialog]')) return
      const k = e.key.toLowerCase()
      if (keys.includes(k)) {
        e.preventDefault()
        held.add(k)
        apply()
      } else if (k === 'escape') {
        endRide()
      } else if (k === 'enter' && document.activeElement === exitBtn.current) {
        // Enter on the focused Exit button still means "open the stop" while riding
        e.preventDefault()
        openNear()
      }
    }
    const up = (e) => {
      held.delete(e.key.toLowerCase())
      apply()
    }
    const blur = () => {
      held.clear()
      apply()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [ride, endRide, openNear])

  // what the camera (or, without a canvas, the scroll) is showing right now
  const onPose = useCallback((c) => {
    if (fill.current) fill.current.style.transform = `scaleX(${c / (N - 1)})`
    if (stage.current) {
      stage.current.dataset.over = c < 0.35 ? '1' : '0'
      stage.current.dataset.echo = Math.abs(c - ECHO) < 0.12 ? '1' : '0'
    }
    const a = Math.round(c)
    if (a !== activeRef.current) {
      activeRef.current = a
      setActive(a)
    }
  }, [])

  // mount the canvas after first paint, only if WebGL exists
  useEffect(() => {
    if (plain) return undefined
    const probe = document.createElement('canvas')
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) {
      setNoGL(true)
      return undefined
    }
    const go = () => {
      setStep(1)
      setLive(true)
    }
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(go, { timeout: 1500 })
      return () => window.cancelIdleCallback(id)
    }
    const id = setTimeout(go, 500)
    return () => clearTimeout(id)
  }, [plain])

  // scroll position -> stop index (GSAP ScrollTrigger, loaded on demand)
  useEffect(() => {
    if (plain) return undefined
    const d = drive.current
    d.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    d.onPose = onPose
    let st = null
    let dead = false
    Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (dead) return
      gsap.registerPlugin(ScrollTrigger)
      const update = (self) => {
        d.target = self.progress * (N - 1)
        if (d.invalidate) d.invalidate()
        else onPose(d.reduced ? Math.round(d.target) : d.target)
      }
      st = ScrollTrigger.create({ trigger: wrap.current, start: `top ${TOP}px`, end: 'bottom bottom', onUpdate: update, onRefresh: update })
      trigger.current = st
    })
    return () => {
      dead = true
      if (st) st.kill()
      trigger.current = null
      d.onPose = null
    }
  }, [plain, onPose])

  // subtle mouse parallax (fine pointers only)
  const onMove = (e) => {
    const d = drive.current
    if (d.reduced || e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    d.px = ((e.clientX - r.left) / r.width - 0.5) * 2
    d.py = -((e.clientY - r.top) / r.height - 0.5) * 2
    if (d.invalidate) d.invalidate()
  }
  const onLeave = () => {
    const d = drive.current
    d.px = 0
    d.py = 0
    if (d.invalidate) d.invalidate()
  }

  const goTo = (i) => {
    const st = trigger.current
    const el = wrap.current
    const start = st ? st.start : el.getBoundingClientRect().top + window.scrollY - TOP
    const end = st ? st.end : start + el.offsetHeight - window.innerHeight
    window.scrollTo({ top: start + ((end - start) * i) / (N - 1) + 1, behavior: drive.current.reduced ? 'auto' : 'smooth' })
  }

  return (
    <>
      <Hero onRide={step >= 3 && !plain ? startRide : null} />
      {!plain && (
        <section
          id="journey"
          ref={wrap}
          aria-label="The Night Ride Lab: a scroll tour of six stops"
          className="relative"
          style={{ height: `calc(100svh - ${TOP + 16}px + ${(N - 1) * LEG_SVH}svh)` }}
        >
          <div className={`wrap sticky ${ride ? 'z-[65]' : ''}`} style={{ top: TOP }}>
            <div
              ref={stage}
              data-over="1"
              data-ride={ride ? '1' : '0'}
              onPointerMove={ride ? undefined : onMove}
              onPointerLeave={ride ? undefined : onLeave}
              className={`nrl-stage grain on-dark overflow-hidden bg-navy ${ride ? 'fixed inset-0 z-[65]' : 'relative rounded-[28px]'}`}
              style={{ height: ride ? '100svh' : `calc(100svh - ${TOP + 16}px)` }}
              role={ride ? 'region' : undefined}
              aria-label={ride ? 'Ride mode' : undefined}
            >
              {live && <StageCanvas drive={drive} narrow={narrow} labels={!narrow} onStep={onStep} />}
              <Poster off={noGL} step={step} hide={step >= 3} />

              {ride && <RideHUD drive={drive} near={near} exitBtn={exitBtn} speedEl={speedEl} onExit={() => endRide()} onOpen={openNear} narrow={narrow} />}

              {step >= 3 && !ride && (
                <button
                  type="button"
                  onClick={startRide}
                  className="absolute right-5 top-14 z-10 inline-flex min-h-[40px] items-center gap-2 rounded-full border border-flood/25 bg-navy/60 px-4 font-mono text-[11px] uppercase tracking-[0.16em] text-flood backdrop-blur hover:border-flood/60 sm:right-8 sm:top-16"
                >
                  Ride the site <span aria-hidden="true">→</span>
                </button>
              )}

              {/* road-line progress: one line, six stops */}
              <nav aria-label="Tour stops" hidden={ride} className="absolute left-5 right-5 top-5 z-10 sm:left-8 sm:right-8 sm:top-6">
                <div className="relative h-6">
                  <div className="absolute inset-x-0 top-1/2 h-px bg-flood/20" />
                  <div ref={fill} className="absolute inset-x-0 top-1/2 h-px origin-left scale-x-0 bg-flood" />
                  <ol className="absolute inset-0">
                    {STOPS.map((s, i) => (
                      <li key={s.id} className="absolute top-0 -translate-x-1/2" style={{ left: `${(i / (N - 1)) * 100}%` }}>
                        <button
                          type="button"
                          onClick={() => goTo(i)}
                          aria-label={`Go to stop ${i}: ${s.name}`}
                          aria-current={i === active ? 'step' : undefined}
                          className="group flex h-6 w-6 items-center justify-center rounded-full"
                        >
                          <span className={`block rounded-full transition-all duration-500 ${i === active ? 'h-2.5 w-2.5 bg-volt ring-4 ring-volt/25' : i < active ? 'h-1.5 w-1.5 bg-flood' : 'h-1.5 w-1.5 bg-flood/40 group-hover:bg-flood'}`} />
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              </nav>

              <ol className={ride ? 'hidden' : 'contents'}>
                {STOPS.map((s, i) => (
                  <StopCard key={s.id} s={s} i={i} active={active} />
                ))}
              </ol>
            </div>
          </div>
        </section>
      )}
    </>
  )
}
