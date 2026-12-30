// The hero: editorial type first, then one scene in the rounded stage. The stage always starts as a
// poster (a still render of the scene, optimised by next/image), so text and buttons never wait on
// 3D. On desktop with a fine pointer, the live scene loads in the background and fades in over the
// identical poster. Phones, reduced motion, save-data and no-WebGL keep the poster. Plain view
// removes the stage entirely (html.plain hides it before first paint).

import dynamic from 'next/dynamic'
import { getImageProps } from 'next/image'
import { useEffect, useRef, useState } from 'react'
import usePlainView from '../lib/usePlainView'
import posterWide from '../assets/hero-wide.jpg'
import posterTall from '../assets/hero-tall.jpg'

const HeroScene = dynamic(() => import('./hero/HeroScene'), { ssr: false })

// Where the engine sits in each poster (percent of the stage), measured when the posters were
// rendered. The live scene moves the label itself, by projecting the same point every frame.
// md crops the 2:1 poster to 16:9 (object-position 30%), so its x shifts a little.
const LABEL_AT = {
  tall: { left: '46.7%', top: '50.7%' },
  md: { left: '38.7%', top: '53.5%' },
  wide: { left: '37.7%', top: '53.5%' },
}

function Poster() {
  const common = { alt: '', sizes: '(min-width: 1280px) 1216px, calc(100vw - 2rem)', quality: 80 }
  const { props: wide } = getImageProps({ ...common, src: posterWide, priority: true })
  const { props: tall } = getImageProps({ ...common, src: posterTall, priority: true })
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={wide.srcSet} sizes={wide.sizes} width={wide.width} height={wide.height} />
      <img {...tall} alt="" className="absolute inset-0 h-full w-full object-cover object-[30%_50%]" />
    </picture>
  )
}

function canLoad3D() {
  const big = window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const saveData = navigator.connection && navigator.connection.saveData
  if (!big || still || saveData) return false
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'))
  } catch (e) {
    return false
  }
}

function Stage() {
  const [plain] = usePlainView()
  const [load, setLoad] = useState(false)
  const [ready, setReady] = useState(false)
  const [running, setRunning] = useState(true)
  const stage = useRef(null)
  const label = useRef(null)

  // Load the live scene only after the page itself has loaded and the browser is idle.
  useEffect(() => {
    if (plain) {
      setLoad(false)
      setReady(false)
      return undefined
    }
    if (!canLoad3D()) return undefined
    let idle
    const start = () => {
      idle = window.requestIdleCallback ? window.requestIdleCallback(() => setLoad(true), { timeout: 2500 }) : window.setTimeout(() => setLoad(true), 800)
    }
    if (document.readyState === 'complete') start()
    else window.addEventListener('load', start, { once: true })
    return () => {
      window.removeEventListener('load', start)
      if (idle && window.cancelIdleCallback) window.cancelIdleCallback(idle)
      else window.clearTimeout(idle)
    }
  }, [plain])

  // Render only while the stage is on screen and the tab is visible.
  useEffect(() => {
    if (!load || !stage.current) return undefined
    let onScreen = true
    const update = () => setRunning(onScreen && document.visibilityState === 'visible')
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting
      update()
    })
    io.observe(stage.current)
    document.addEventListener('visibilitychange', update)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [load])

  return (
    <div className="hero-stage wrap">
      <div
        ref={stage}
        role="img"
        aria-label="A black retro single-cylinder motorcycle parked on its side stand on a coast road at dusk, headlamp on, street lamps along the sea wall."
        className="relative aspect-[4/5] overflow-hidden rounded-[2rem] bg-navy md:aspect-[16/9] lg:aspect-[2/1]"
      >
        <Poster />
        {load && (
          <div className={`absolute inset-0 transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`}>
            <HeroScene view="wide" running={running} labelRef={label} onReady={() => setReady(true)} />
          </div>
        )}
        {/* the one label: real, readable, pinned to the engine */}
        <div
          ref={label}
          aria-hidden="true"
          className="hero-label pointer-events-none absolute z-10"
          style={{ '--lt-l': LABEL_AT.tall.left, '--lt-t': LABEL_AT.tall.top, '--lm-l': LABEL_AT.md.left, '--lm-t': LABEL_AT.md.top, '--lw-l': LABEL_AT.wide.left, '--lw-t': LABEL_AT.wide.top }}
        >
          <span className="absolute -left-[3px] -top-[3px] h-[6px] w-[6px] rounded-full bg-flood shadow-[0_0_0_3px_rgba(255,243,214,0.18)]" />
          <span className="hero-leader absolute left-0 top-0 h-px origin-left bg-flood/55" />
          <span className="hero-pill absolute whitespace-nowrap rounded-full border border-flood/20 bg-shack/75 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-flood backdrop-blur-sm">
            Single cyl / 350
          </span>
        </div>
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
