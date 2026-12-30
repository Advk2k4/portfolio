// The hero: editorial type first, then one photographic scene in the rounded stage. The scene is a
// still, rendered offline in Blender from tools/blender (the bike is modelled from photos of the
// real one, with no badges or lettering), and served by next/image as wide and tall crops. On desktop
// it idles: a very slow drift, a little mouse parallax and a faint headlamp flicker, all CSS. Phones
// and reduced motion get the still frame. Plain view removes the stage (html.plain hides it before
// first paint).

import { getImageProps } from 'next/image'
import { useEffect, useRef } from 'react'
import posterWide from '../assets/hero-wide.jpg'
import posterTall from '../assets/hero-tall.jpg'

// Where the engine and the headlamp sit in each crop (percent of the stage), printed by
// tools/blender/render.py. md crops the 2:1 render to 16:9 around its centre.
const AT = {
  tall: { engine: ['54.2%', '54.1%'], lamp: ['33.5%', '39.1%'] },
  md: { engine: ['53.3%', '56.4%'], lamp: ['39.2%', '33.5%'] },
  wide: { engine: ['52.9%', '56.4%'], lamp: ['40.4%', '33.5%'] },
}

function vars(key) {
  const out = {}
  for (const [bp, short] of [['tall', 't'], ['md', 'm'], ['wide', 'w']]) {
    out[`--${short}-${key}-l`] = AT[bp][key][0]
    out[`--${short}-${key}-t`] = AT[bp][key][1]
  }
  return out
}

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

function Stage() {
  const stage = useRef(null)

  // Mouse parallax, desktop only: the scene leans a few pixels away from the pointer.
  useEffect(() => {
    const el = stage.current
    if (!el) return undefined
    const ok = window.matchMedia('(min-width: 1024px) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    if (!ok.matches) return undefined
    let raf = 0
    const move = (e) => {
      const r = el.getBoundingClientRect()
      const x = (e.clientX - r.left) / r.width - 0.5
      const y = (e.clientY - r.top) / r.height - 0.5
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--px', (-x * 14).toFixed(2) + 'px')
        el.style.setProperty('--py', (-y * 8).toFixed(2) + 'px')
      })
    }
    const leave = () => {
      el.style.setProperty('--px', '0px')
      el.style.setProperty('--py', '0px')
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(raf)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [])

  return (
    <div className="hero-stage wrap">
      <div
        ref={stage}
        role="img"
        aria-label="A matte black retro single-cylinder motorcycle with white-wall tyres, parked on its side stand at the kerb of a coast road at dusk, headlamp on, street lamps along the sea wall."
        className="relative aspect-[4/5] overflow-hidden rounded-[2rem] bg-navy md:aspect-[16/9] lg:aspect-[2/1]"
      >
        <div className="hero-parallax absolute inset-0">
          <div className="hero-drift absolute inset-0" style={{ ...vars('engine'), ...vars('lamp') }}>
            <Poster />
            <span aria-hidden="true" className="hero-flicker pointer-events-none absolute" />
            {/* the one label: real, readable, pinned to the engine */}
            <div aria-hidden="true" className="hero-label pointer-events-none absolute z-10">
              <span className="absolute -left-[3px] -top-[3px] h-[6px] w-[6px] rounded-full bg-flood shadow-[0_0_0_3px_rgba(255,243,214,0.18)]" />
              <span className="hero-leader absolute left-0 top-0 h-px origin-left bg-flood/55" />
              <span className="hero-pill absolute whitespace-nowrap rounded-full border border-flood/20 bg-shack/75 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-flood backdrop-blur-sm">
                Single cyl / 350
              </span>
            </div>
          </div>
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
