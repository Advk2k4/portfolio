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

function Hero() {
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
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.16em] text-muted">B.S. Computer Engineering · UMass Amherst ’26</p>
        </div>
      </div>
    </section>
  )
}

function Poster({ off }) {
  return (
    <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_20%_0%,#2A2440_0%,#0B1026_55%)]">
      <p className="absolute right-5 top-12 font-mono text-[10px] uppercase tracking-[0.2em] text-flood/50 sm:right-8">
        {off ? '3D is off on this device · the tour still works' : 'Warming up the engine'}
      </p>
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
  const drive = useRef({ target: 0, px: 0, py: 0, reduced: false, invalidate: null, onPose: null })

  // what the camera (or, without a canvas, the scroll) is showing right now
  const onPose = useCallback((c) => {
    if (fill.current) fill.current.style.transform = `scaleX(${c / (N - 1)})`
    if (stage.current) {
      stage.current.dataset.over = c < 0.35 ? '1' : '0'
      stage.current.dataset.echo = Math.abs(c - ECHO) < 0.3 ? '1' : '0'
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
    const go = () => setLive(true)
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
      <Hero />
      {!plain && (
        <section
          id="journey"
          ref={wrap}
          aria-label="The Night Ride Lab: a scroll tour of six stops"
          className="relative"
          style={{ height: `calc(100svh - ${TOP + 16}px + ${(N - 1) * LEG_SVH}svh)` }}
        >
          <div className="wrap sticky" style={{ top: TOP }}>
            <div
              ref={stage}
              data-over="1"
              onPointerMove={onMove}
              onPointerLeave={onLeave}
              className="nrl-stage grain on-dark relative overflow-hidden rounded-[28px] bg-navy"
              style={{ height: `calc(100svh - ${TOP + 16}px)` }}
            >
              {live ? <StageCanvas drive={drive} narrow={narrow} labels={!narrow} /> : <Poster off={noGL} />}

              {/* road-line progress: one line, six stops */}
              <nav aria-label="Tour stops" className="absolute left-5 right-5 top-5 z-10 sm:left-8 sm:right-8 sm:top-6">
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

              <ol className="contents">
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
