import { useEffect, useRef, useState } from 'react'

// The homepage hero: the name in big type over a live 3D LED wall (components/led/createMatrix.js).
// The wall cycles through pictures that each stand for one part of the work, with a caption that
// links into the page. Move the cursor over it to push light through the blocks, drag to tilt
// it, click to send a shockwave and skip ahead. Scrolling away scatters the blocks.

export const LINKS = [
  { label: 'GitHub', href: 'https://github.com/Advk2k4', external: true },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/aadvikm', external: true },
  { label: 'Email', href: 'mailto:aadvikmishra7@gmail.com' },
]

const FRAMES = [
  { shape: 'hello', color: '#D5F542', title: 'Hi, I’m Aadvik', text: 'Computer engineer, UMass Amherst class of 2026.', href: '#about', cta: 'About me' },
  { shape: 'chip', color: '#D5F542', title: 'Hardware', text: 'Custom PCBs in KiCad, from part selection to board bring-up.', href: '#projects', cta: 'See projects' },
  { shape: 'wave', color: '#FF5B23', title: 'EchoSafe', text: 'Ear-worn sound alerts for deaf and hard-of-hearing people. 91% accurate on an ESP32-S3.', href: '#echosafe', cta: 'Open EchoSafe' },
  { shape: 'noc', color: '#5B7BFF', title: 'Silicon', text: 'Chips from RTL to layout in Cadence and Synopsys tools.', href: '#p-noc', cta: 'See the chip' },
  { shape: 'code', color: '#D5F542', title: 'Software', text: 'Python, Java, C and C++. ML pipelines and web apps.', href: '#skills', cta: 'See skills' },
  { shape: 'bike', color: '#FF5B23', title: 'Off the clock', text: 'Riding my Royal Enfield Goan Classic 350 and watching Real Madrid.', href: '#about', cta: 'More about me' },
]

function Arrow({ dir }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d={dir < 0 ? 'M9 2 4 7l5 5' : 'm5 2 5 5-5 5'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function HeroMatrix() {
  const cardRef = useRef(null)
  const mountRef = useRef(null)
  const h1Ref = useRef(null)
  const api = useRef(null)
  const [frame, setFrame] = useState(0)
  const [live, setLive] = useState(false)

  useEffect(() => {
    let dead = false
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const probe = document.createElement('canvas')
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return

    let io
    let onScroll
    ;(async () => {
      const [{ createMatrix }] = await Promise.all([import('./led/createMatrix'), document.fonts?.ready])
      if (dead || !mountRef.current) return
      const font = getComputedStyle(h1Ref.current).fontFamily
      try {
        api.current = createMatrix(mountRef.current, { frames: FRAMES, font, reduced, onFrame: setFrame })
      } catch {
        return
      }
      setLive(true)
      io = new IntersectionObserver(([e]) => api.current?.setVisible(e.isIntersecting))
      io.observe(cardRef.current)
      onScroll = () => {
        if (reduced || !cardRef.current) return
        const r = cardRef.current.getBoundingClientRect()
        api.current?.setScroll(Math.min(1, Math.max(0, -r.top / (r.height * 0.85))))
      }
      window.addEventListener('scroll', onScroll, { passive: true })
      onScroll()
    })()
    return () => {
      dead = true
      io?.disconnect()
      if (onScroll) window.removeEventListener('scroll', onScroll)
      api.current?.dispose()
      api.current = null
    }
  }, [])

  const f = FRAMES[frame]
  const go = (d) => api.current && (d > 0 ? api.current.next() : api.current.prev())

  return (
    <section id="home" className="bg-paper px-2 pb-2 pt-[76px] sm:px-3 sm:pb-3 sm:pt-[84px]">
      <div
        ref={cardRef}
        className="on-dark relative isolate min-h-[max(calc(100svh-84px),740px)] overflow-hidden rounded-[22px] bg-night text-paper sm:h-[calc(100svh-96px)] sm:min-h-[620px] sm:rounded-[28px]"
      >
        {/* a flat dot grid shows until the 3D wall is ready (and stays if WebGL is unavailable) */}
        <div aria-hidden="true" className="led-dots absolute inset-0 -z-20" />
        <div
          ref={mountRef}
          aria-hidden="true"
          className={`absolute inset-0 -z-10 transition-opacity duration-700 ${live ? 'opacity-100' : 'opacity-0'}`}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(120%_70%_at_0%_100%,rgba(15,16,19,0.92)_20%,rgba(15,16,19,0)_62%)]"
        />

        <div className="pointer-events-none flex min-h-[inherit] flex-col p-5 sm:h-full sm:min-h-0 sm:p-8 lg:p-10">
          <div className="flex items-start justify-between gap-4">
            <p className="enter chip pointer-events-auto border-paper/25 bg-night/70 text-paper backdrop-blur" style={{ '--d': '0ms' }}>
              <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[#2BB24C]" aria-hidden="true" />
              Open to full-time roles
            </p>
            {live && (
              <p className="hidden font-mono text-[11px] uppercase tracking-[0.18em] text-paper/45 lg:block">
                Move · drag · click the wall
              </p>
            )}
          </div>

          {/* the LED pictures show through this gap */}
          <div className="min-h-[230px] flex-1 sm:min-h-0" />
          <div className="grid items-end gap-6 lg:grid-cols-[1fr_minmax(300px,360px)] lg:gap-10">
            <div>
              <h1
                ref={h1Ref}
                translate="no"
                className="enter font-display text-[clamp(3.2rem,15vw,5rem)] font-extrabold leading-[0.84] tracking-[-0.045em] sm:text-[clamp(4.5rem,11.5vw,11rem)]"
                style={{ '--d': '80ms' }}
              >
                Aadvik
                <br />
                Mishra
              </h1>
              <p className="enter mt-5 max-w-md text-lg leading-snug text-paper/85 sm:text-xl" style={{ '--d': '160ms' }}>
                Computer engineer. I build the hardware, the firmware, and the software around it.
              </p>
              <div className="enter pointer-events-auto mt-6 flex flex-wrap items-center gap-x-3 gap-y-3" style={{ '--d': '240ms' }}>
                <a href="#echosafe" className="btn border-2 border-lime bg-lime text-ink shadow-[3px_3px_0_#FF5B23] hover:-translate-y-0.5">
                  See my work <span aria-hidden="true">↓</span>
                </a>
                <a href="/AadvikMishra_Resume.pdf" target="_blank" rel="noopener noreferrer" className="btn border-2 border-paper/40 text-paper hover:bg-paper hover:text-ink">
                  Résumé
                </a>
                <ul className="flex flex-wrap gap-x-4 sm:ml-2" aria-label="Find me online">
                  {LINKS.map((l) => (
                    <li key={l.label}>
                      <a
                        href={l.href}
                        {...(l.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                        className="link-draw inline-flex min-h-[44px] items-center text-sm font-semibold text-paper/80 hover:text-lime"
                      >
                        {l.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {live && (
              <div className="pointer-events-auto rounded-2xl border border-paper/15 bg-night/75 p-4 backdrop-blur-md sm:p-5" aria-live="polite">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-paper/55">
                    <span style={{ color: f.color }}>{String(frame + 1).padStart(2, '0')}</span> / {String(FRAMES.length).padStart(2, '0')}
                  </p>
                  <div className="flex gap-1.5">
                    {[-1, 1].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => go(d)}
                        aria-label={d < 0 ? 'Previous picture' : 'Next picture'}
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-paper/20 text-paper/80 transition-colors hover:border-lime hover:text-lime"
                      >
                        <Arrow dir={d} />
                      </button>
                    ))}
                  </div>
                </div>
                <div key={frame} className="enter" style={{ '--d': '0ms' }}>
                  <p className="mt-1 font-display text-xl sm:mt-2 sm:text-2xl font-extrabold tracking-tight sm:text-[1.7rem]">{f.title}</p>
                  <p className="mt-1.5 hidden text-[15px] leading-snug text-paper/75 sm:block">{f.text}</p>
                  <a href={f.href} className="mt-1 inline-flex sm:mt-3 min-h-[36px] items-center gap-1.5 text-sm font-semibold" style={{ color: f.color }}>
                    {f.cta} <span aria-hidden="true">→</span>
                  </a>
                </div>
                <div className="mt-3 flex gap-1" aria-hidden="true">
                  {FRAMES.map((x, i) => (
                    <span key={i} className="h-1 flex-1 rounded-full transition-colors duration-500" style={{ background: i === frame ? f.color : 'rgba(245,241,232,0.15)' }} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
