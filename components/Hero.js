import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import dynamic from 'next/dynamic'
import SignalCanvas from './SignalCanvas'

const PlayMode = dynamic(() => import('./PlayMode'), { ssr: false })

const LINKS = [
  { label: 'GitHub', href: 'https://github.com/Advk2k4', external: true },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/aadvikm', external: true },
  { label: 'Email', href: 'mailto:aadvikmishra7@gmail.com' },
]

// Parts on the 3D board, also offered as plain links for keyboard and screen-reader users.
const BOARD_LINKS = [
  { label: 'EchoSafe', href: '#echosafe' },
  { label: 'MicroVibe', href: '#p-microvibe' },
  { label: 'TinyTemp', href: '#p-tinytemp' },
  { label: 'Digit recognition on an FPGA', href: '#p-digit' },
  { label: '3×3 mesh network-on-chip', href: '#p-noc' },
]

const PHOTO_URL = '/_next/image?url=%2FAadvik.jpeg&w=640&q=80'

function BouncyName({ text }) {
  return (
    <span aria-hidden="true" className="block">
      {text.split('').map((ch, i) => (
        <span
          key={i}
          className="inline-block transition-[transform,color] duration-200 ease-out hover:-translate-y-[0.08em] hover:text-signal"
        >
          {ch}
        </span>
      ))}
    </span>
  )
}

function Sticker() {
  return (
    <div className="sticker relative aspect-square w-full">
      <svg viewBox="0 0 200 200" className="ring-spin absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <path id="ring" d="M100,100 m-88,0 a88,88 0 1,1 176,0 a88,88 0 1,1 -176,0" />
        </defs>
        <circle cx="100" cy="100" r="99" fill="#D5F542" stroke="#141414" strokeWidth="2" />
        <text className="font-mono" fontSize="10.5" letterSpacing="2.4" fill="#141414">
          <textPath href="#ring">EMBEDDED · FIRMWARE · HARDWARE · VLSI · MACHINE LEARNING · SOFTWARE ·</textPath>
        </text>
      </svg>
      <div className="absolute inset-[13%] overflow-hidden rounded-full border-2 border-ink bg-cream">
        <Image src="/Aadvik.jpeg" alt="Portrait of Aadvik Mishra" fill priority sizes="(max-width: 768px) 66vw, 340px" className="object-cover" />
      </div>
    </div>
  )
}

export default function Hero() {
  const [paused, setPaused] = useState(false)
  // 'pending' until we know if 3D can run, then 'on' or 'off' (2D fallback)
  const [three, setThree] = useState('pending')
  const [driving, setDriving] = useState(false)
  const [fonts, setFonts] = useState(null)
  const stageRef = useRef(null)
  const apiRef = useRef(null)
  const monoProbe = useRef(null)
  const displayProbe = useRef(null)

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let cancelled = false
    let idle = 0
    const start = async () => {
      const mod = await import('./BoardScene')
      if (cancelled) return
      if (!mod.supportsWebGL()) return setThree('off')
      await document.fonts.ready
      if (cancelled || !stageRef.current) return
      const f = {
        mono: getComputedStyle(monoProbe.current).fontFamily,
        display: getComputedStyle(displayProbe.current).fontFamily,
      }
      setFonts(f)
      try {
        apiRef.current = mod.createBoardScene(stageRef.current, {
          mode: 'hero',
          fonts: f,
          photoUrl: PHOTO_URL,
          onSelect: (p) => {
            window.location.hash = p.anchor
          },
        })
        setThree('on')
      } catch (e) {
        setThree('off')
      }
    }
    if (reduce) {
      setThree('off')
    } else {
      const ric = window.requestIdleCallback || ((cb) => setTimeout(cb, 250))
      idle = ric(() => start(), { timeout: 1500 })
    }
    return () => {
      cancelled = true
      if (window.cancelIdleCallback && idle) window.cancelIdleCallback(idle)
      apiRef.current && apiRef.current.dispose()
      apiRef.current = null
    }
  }, [])

  useEffect(() => {
    apiRef.current && apiRef.current.setPaused(paused || driving)
  }, [paused, driving])

  // At the very top of the page, W/A/S/D or ↑ drops you straight into the world.
  // (↓ and the other arrows are left alone so keyboard users can still scroll.)
  useEffect(() => {
    if (three !== 'on' || driving) return
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const t = e.target
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (window.scrollY > 40) return
      const k = e.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'arrowup'].includes(k)) {
        e.preventDefault()
        setDriving(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [three, driving])

  const closeDrive = useCallback(() => setDriving(false), [])
  const on = three === 'on'

  return (
    <section id="home" className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-paper pt-24">
      {/* used to read the site's font names for the 3D labels */}
      <span ref={monoProbe} aria-hidden="true" className="pointer-events-none absolute font-mono opacity-0" />
      <span ref={displayProbe} aria-hidden="true" className="pointer-events-none absolute font-display opacity-0" />

      {!on && (
        <SignalCanvas
          paused={paused}
          className="absolute inset-0 -z-20 h-full w-full [mask-image:linear-gradient(180deg,transparent_45%,#000_80%)] md:[mask-image:linear-gradient(90deg,transparent_34%,rgba(0,0,0,0.6)_52%,#000_70%)]"
        />
      )}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-b from-transparent to-paper" />

      <div className="wrap grid flex-1 items-center gap-10 pb-16 pt-6 md:grid-cols-[1fr_1.1fr] md:gap-6">
        <div>
          <p className="enter chip mb-7 border-ink bg-paper" style={{ '--d': '0ms' }}>
            <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[#2BB24C]" aria-hidden="true" />
            Open to full-time roles
          </p>

          <h1
            aria-label="Aadvik Mishra"
            translate="no"
            className="enter font-display text-[clamp(4rem,19vw,8.5rem)] font-extrabold leading-[0.86] tracking-[-0.04em] md:text-[clamp(4rem,9.5vw,8.5rem)]"
            style={{ '--d': '80ms' }}
          >
            <BouncyName text="Aadvik" />
            <BouncyName text="Mishra" />
          </h1>

          <p className="enter mt-6 max-w-md text-xl leading-snug text-ink sm:text-2xl" style={{ '--d': '160ms' }}>
            Computer engineer. I build the hardware, the firmware, and the software around it.
          </p>

          <div className="enter mt-9 flex flex-wrap items-center gap-3" style={{ '--d': '240ms' }}>
            <a href="#echosafe" className="btn btn-solid">
              See my work
              <span aria-hidden="true">↓</span>
            </a>
            <a href="/AadvikMishra_Resume.pdf" target="_blank" rel="noopener noreferrer" className="btn btn-outline bg-paper">
              Download résumé
            </a>
          </div>

          <ul className="enter mt-5 flex flex-wrap gap-2" style={{ '--d': '300ms' }} aria-label="Find me online">
            {LINKS.map((l) => (
              <li key={l.label}>
                <a
                  href={l.href}
                  {...(l.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-ink/15 bg-cream px-4 text-sm font-semibold text-ink transition-[transform,background-color] duration-150 hover:-translate-y-0.5 hover:bg-ink hover:text-paper"
                >
                  {l.label}
                  {l.external && <span aria-hidden="true">↗</span>}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="enter relative mx-auto w-full max-w-[640px]" style={{ '--d': '200ms' }}>
          <div className="relative aspect-[4/3] w-full md:aspect-square">
            {/* 2D sticker: shown until the 3D board is ready, and kept when 3D can't run */}
            <div
              className={`absolute inset-0 flex items-center justify-center transition-opacity duration-700 ${on ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
              aria-hidden={on}
            >
              <div className="w-[min(82vw,360px)] md:w-[78%] md:max-w-[440px]">
                <Sticker />
              </div>
            </div>
            {/* 3D board */}
            <div
              ref={stageRef}
              role="img"
              aria-label="A 3D circuit board with Aadvik's projects as parts: EchoSafe, MicroVibe, TinyTemp, an FPGA and a network-on-chip, with his photo in the middle. Drag to turn it; click a part to jump to that project."
              className={`absolute inset-0 transition-opacity duration-700 ${on ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
            />
          </div>

          {on && (
            <div className="enter mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 md:-mt-6">
              <button type="button" onClick={() => setDriving(true)} className="btn btn-solid min-h-[44px] px-5 text-sm">
                <span aria-hidden="true">🕹️</span> Play: drive around my work
              </button>
              <p className="font-mono text-xs text-muted">
                <span className="hidden [@media(pointer:fine)]:inline">or press W / ↑ · </span>drag to turn · click a part
              </p>
            </div>
          )}
          <ul className="sr-only" aria-label="Projects on the board">
            {BOARD_LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href}>{l.label}</a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-pressed={paused}
        aria-label={paused ? 'Play background animation' : 'Pause background animation'}
        title={paused ? 'Play background animation' : 'Pause background animation'}
        className="absolute bottom-5 right-4 hidden h-11 w-11 items-center justify-center rounded-full text-ink/45 transition-colors hover:bg-cream hover:text-ink motion-safe:flex sm:right-6"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          {paused ? <path d="M3 1.5v11l9-5.5z" fill="currentColor" /> : <path d="M3 1.5h3v11H3zM8 1.5h3v11H8z" fill="currentColor" />}
        </svg>
      </button>

      {driving && fonts && <PlayMode fonts={fonts} onClose={closeDrive} />}
    </section>
  )
}
