// The hero: editorial type first, then the stage: Aadvik's bike garage, which is the menu. It starts as a
// still (rendered in Blender from tools/blender, modelled from photos of the real bike),
// so text and buttons never wait on 3D. On desktop the live scene then fades in over the
// same picture; phones, reduced motion and save-data load it only when asked. Each thing in
// the garage opens a card about one section. The menu row under the stage does the same without 3D, and all of
// it repeats content that is on the page, so plain view can remove the stage.

import dynamic from 'next/dynamic'
import { getImageProps } from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'
import posterWide from '../assets/hero-wide.jpg'
import posterTall from '../assets/hero-tall.jpg'
import usePlainView from '../lib/usePlainView'
import { openCase } from '../lib/caseStudies'
import StopPanel from './hero/StopPanel'
import { STOPS } from './hero/stops'

const BikeScene = dynamic(() => import('./hero/BikeScene'), { ssr: false })

function Poster() {
  const common = { alt: '', sizes: '(min-width: 1280px) 1216px, calc(100vw - 2rem)', quality: 82 }
  const { props: wide } = getImageProps({ ...common, src: posterWide, priority: true })
  const { props: tall } = getImageProps({ ...common, src: posterTall, priority: true })
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={wide.srcSet} sizes={wide.sizes} width={wide.width} height={wide.height} />
      <img {...tall} alt="" className="absolute inset-0 h-full w-full object-cover" />
    </picture>
  )
}

const media = (q) => window.matchMedia(q).matches

function hasWebGL() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'))
  } catch (e) {
    return false
  }
}

function Stage() {
  const [plain] = usePlainView()
  const [mode, setMode] = useState('poster') // poster, loading, live, or none (no WebGL)
  const [still, setStill] = useState(false)
  const [active, setActive] = useState(null)
  const [hot, setHot] = useState(null)
  const [running, setRunning] = useState(true)
  const stage = useRef(null)
  const panel = useRef(null)
  const opener = useRef(null)
  const dots = useRef([])
  const [turned, setTurned] = useState(false)
  const [resets, setResets] = useState(0)
  const [role, setRole] = useState(0) // which milestone the mirror shows
  const [drawer, setDrawer] = useState(0) // which drawer of the tool chest is out
  const onTurned = useCallback(() => setTurned(true), [])

  const load = useCallback(() => setMode((m) => (m !== 'poster' ? m : hasWebGL() ? 'loading' : 'none')), [])

  useEffect(() => {
    if (plain) {
      setMode('poster')
      setActive(null)
      return undefined
    }
    const calm = media('(prefers-reduced-motion: reduce)')
    setStill(calm)
    const saveData = navigator.connection && navigator.connection.saveData
    if (calm || saveData || !media('(min-width: 1024px) and (pointer: fine)')) return undefined
    let idle
    const ric = window.requestIdleCallback
    const start = () => {
      idle = ric ? ric(load, { timeout: 2500 }) : setTimeout(load, 800)
    }
    if (document.readyState === 'complete') start()
    else window.addEventListener('load', start, { once: true })
    return () => {
      window.removeEventListener('load', start)
      if (ric) window.cancelIdleCallback(idle)
      else clearTimeout(idle)
    }
  }, [plain, load])

  // draw only while the stage is on screen and the tab is visible
  useEffect(() => {
    if (!stage.current) return undefined
    let on = true
    const update = () => setRunning(on && document.visibilityState === 'visible')
    const io = new IntersectionObserver(([e]) => {
      on = e.isIntersecting
      update()
    })
    io.observe(stage.current)
    document.addEventListener('visibilitychange', update)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  const open = useCallback((id, from) => {
    load()
    if (from) opener.current = from
    setHot(null)
    setTurned(false)
    setRole(0)
    setDrawer(0)
    setActive(id)
  }, [load])

  const close = useCallback(() => {
    setTurned(false)
    setActive(null)
    if (opener.current) opener.current.focus({ preventScroll: true })
    opener.current = null
  }, [])

  useEffect(() => {
    if (!active) return undefined
    if (panel.current) panel.current.focus({ preventScroll: true })
    const key = (e) => {
      if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) close()
    }
    window.addEventListener('keydown', key)
    // on small screens the card sits under the picture, which gets shorter so that both are in view
    if (!media('(min-width: 1024px)') && stage.current) stage.current.scrollIntoView({ block: 'start' })
    return () => window.removeEventListener('keydown', key)
  }, [active, close])

  const live = mode === 'live'
  const lit = hot || active
  const onReady = useCallback(() => setMode('live'), [])
  // hover and keyboard focus, on a dot or on a button below, all light the same part
  const light = (id) => ({
    onPointerEnter: () => setHot(id),
    onPointerLeave: () => setHot(null),
    onFocus: (e) => e.currentTarget.matches(':focus-visible') && setHot(id),
    onBlur: () => setHot(null),
  })
  return (
    <div className="hero-stage wrap">
      <div className="relative">
        <div
          ref={stage}
          role="group"
          aria-label="A dim workshop with a lit sign, Aadvik's Bike Garage: a matte black retro motorcycle, a red tool chest, a workbench with six job sheets pinned above it, and a wall phone. Each opens a section of this site; the buttons below do the same."
          className={`relative scroll-mt-20 overflow-hidden rounded-[2rem] bg-navy md:aspect-[16/9] lg:aspect-[2/1] ${active ? 'aspect-[4/3]' : 'aspect-[4/5]'}`}
        >
          <Poster />
          {mode !== 'poster' && mode !== 'none' && (
            <div data-live={live ? '' : undefined} className={`hero-live absolute inset-0 transition-opacity duration-1000 ${live ? 'opacity-100' : 'opacity-0'}`}>
              <div aria-hidden="true" className={`absolute inset-0 ${hot ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}>
                <BikeScene active={active} hot={hot || active} setHot={setHot} onPick={open} onReady={onReady} still={still} running={running} dots={dots} resets={resets} onTurned={onTurned} role={role} drawer={drawer} onDrawer={setDrawer} onSheet={openCase} />
              </div>
              {/* a dot on each thing; its name shows on hover or focus, and lights the matching button below */}
              <div className="pointer-events-none absolute inset-0">
                {STOPS.map((s, i) => (
                  <div key={s.id} ref={(el) => { dots.current[i] = el }} className="absolute left-0 top-0" style={{ visibility: 'hidden' }}>
                    <button
                      type="button"
                      aria-label={`${s.label}, ${s.where}`}
                      aria-pressed={active === s.id}
                      onClick={(e) => open(s.id, e.currentTarget)}
                      {...light(s.id)}
                      className={`hero-tag hero-tag-${s.id} ${lit === s.id ? 'is-hot' : ''}`}
                    >
                      <span className="hero-tag-dot" />
                      <span className="hero-tag-text">{s.label}</span>
                    </button>
                  </div>
                ))}
              </div>
              {turned && (
                <button type="button" onClick={() => { setTurned(false); setResets((n) => n + 1) }} className="absolute left-5 top-5 min-h-[2.75rem] rounded-full border border-flood/20 bg-shack/60 px-4 text-sm text-flood/90 backdrop-blur-sm hover:bg-shack/80">
                  Reset view
                </button>
              )}
            </div>
          )}
          {!live && mode !== 'none' && (
            <button type="button" onClick={load} disabled={mode === 'loading'} className="absolute bottom-5 left-1/2 min-h-[2.75rem] -translate-x-1/2 whitespace-nowrap rounded-full border border-flood/25 bg-shack/80 px-5 text-sm font-semibold text-flood backdrop-blur-sm lg:left-6 lg:translate-x-0">
              {mode === 'loading' ? 'Opening the garage…' : 'Step into the garage'}
            </button>
          )}
          {live && !active && (
            <p className="pointer-events-none absolute bottom-5 left-0 right-0 text-center text-sm text-flood/85 lg:left-7 lg:text-left">Drag to look round the garage. Pick a dot, or the thing itself.</p>
          )}
        </div>
        {active && <StopPanel key={active} id={active} onClose={close} panelRef={panel} role={role} setRole={setRole} drawer={drawer} setDrawer={setDrawer} />}
      </div>
      <div role="group" aria-label="Explore the garage" className="mt-4 flex flex-wrap gap-2">
        {STOPS.map((s) => (
          <button
            key={s.id}
            type="button"
            data-stop={s.id}
            aria-pressed={active === s.id}
            onClick={(e) => (active === s.id ? close() : open(s.id, e.currentTarget))}
            {...light(s.id)}
            className={`min-h-[2.75rem] rounded-full border px-4 text-left text-sm transition-colors ${active === s.id ? 'border-ink bg-ink text-paper' : hot === s.id ? 'border-ink' : 'border-ink/20'}`}
          >
            <span className="font-semibold">{s.label}</span>
            <span className={`ml-2 hidden sm:inline ${active === s.id ? 'text-paper/70' : 'text-muted'}`}>{s.where}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default function Hero() {
  return (
    <section id="home" className="pb-16 pt-28 sm:pb-24 sm:pt-36">
      <div className="wrap">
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
      </div>
      <div className="enter mt-12 sm:mt-16" style={{ '--d': '220ms' }}>
        <Stage />
      </div>
    </section>
  )
}
