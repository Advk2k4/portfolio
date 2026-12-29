import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HALF, ZONES } from './world/data'

// Full-screen drivable world. Loaded only when someone presses Play or an arrow key on the hero.
// Keyboard: arrows/WASD drive, Shift boost, Space jump, H horn, R reset, M mute, Enter open, Esc leave.

const TOASTS = {
  strike: (e) => (e.count > 1 ? `Strike ×${e.count}!` : 'Strike! All ten capacitors down'),
  noc: () => 'Mesh routed! All nine routers lit',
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
      const k = n / (HALF * 2)
      const X = (x) => (x + HALF) * k
      const Y = (z) => (z + HALF) * k
      g.clearRect(0, 0, n, n)
      g.fillStyle = '#1E43EE'
      g.fillRect(0, 0, n, n)
      g.strokeStyle = '#FFB45A'
      g.lineWidth = 3 * k
      for (const z of ZONES) {
        g.beginPath()
        g.moveTo(X(0), Y(0))
        g.lineTo(X(z.x), Y(z.z))
        g.stroke()
      }
      for (const z of ZONES) {
        g.fillStyle = 'rgba(14,26,61,0.85)'
        g.beginPath()
        g.arc(X(z.x), Y(z.z), z.r * k, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = z.color
        g.beginPath()
        g.arc(X(z.x), Y(z.z), 3.2 * k * 1.4, 0, Math.PI * 2)
        g.fill()
      }
      g.save()
      g.translate(X(s.x), Y(s.z))
      g.rotate(-s.heading)
      g.fillStyle = '#FF5B23'
      g.strokeStyle = '#F5F1E8'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(0, -9)
      g.lineTo(6, 7)
      g.lineTo(-6, 7)
      g.closePath()
      g.fill()
      g.stroke()
      g.restore()
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [stateRef])
  return <canvas ref={ref} width={300} height={300} aria-hidden="true" className="h-[120px] w-[120px] rounded-2xl border-2 border-ink sm:h-[150px] sm:w-[150px]" />
}

export default function PlayMode({ fonts, onClose }) {
  const stage = useRef(null)
  const dialog = useRef(null)
  const apiRef = useRef(null)
  const stateRef = useRef({ x: 0, z: 1.5, heading: 0, speed: 0 })
  const pad = useRef(null)
  const [ready, setReady] = useState(false)
  const [zone, setZone] = useState(null)
  const [toast, setToast] = useState(null)
  const [echo, setEcho] = useState(null)
  const [muted, setMuted] = useState(false)
  const [help, setHelp] = useState(true)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const toastTimer = useRef(0)

  const showToast = (text) => {
    setToast(text)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2600)
  }

  const go = useCallback(
    (href) => {
      onClose()
      setTimeout(() => {
        window.location.hash = href
      }, 30)
    },
    [onClose]
  )

  useEffect(() => {
    let disposed = false
    let api = null
    import('./world/createWorld').then(({ createWorld }) => {
      if (disposed || !stage.current) return
      api = createWorld(stage.current, {
        fonts,
        photoUrl: '/_next/image?url=%2FAadvik.jpeg&w=640&q=80',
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
      api.startAudio()
      apiRef.current = api
      if (/[?&]debug\b/.test(window.location.search)) window.__world = api
      setReady(true)
    })
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.current && dialog.current.focus()
    const hideHelp = setTimeout(() => setHelp(false), 9000)
    return () => {
      disposed = true
      clearTimeout(hideHelp)
      clearTimeout(toastTimer.current)
      document.body.style.overflow = prev
      api && api.dispose()
    }
  }, [fonts])

  useEffect(() => {
    apiRef.current && apiRef.current.setMuted(muted)
  }, [muted, ready])

  // keyboard
  useEffect(() => {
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
      const k = e.key.toLowerCase()
      if (k === 'escape') return onClose()
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault()
      if (k === 'enter' && zone && document.activeElement === dialog.current) {
        if (zone.anchor) go(zone.anchor)
        return
      }
      if (e.repeat && [' ', 'h', 'r', 'm'].includes(k)) return
      if (k === ' ') apiRef.current && apiRef.current.jump()
      if (k === 'h') apiRef.current && apiRef.current.horn()
      if (k === 'r') apiRef.current && apiRef.current.reset()
      if (k === 'm') setMuted((m) => !m)
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) setHelp(false)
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
  }, [onClose, zone, go])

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

  const target = typeof document !== 'undefined' ? document.getElementById('app-root') || document.body : null
  if (!target) return null

  return createPortal(
    <div
      ref={dialog}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Drive around Aadvik's workbench"
      className="fixed inset-0 z-[70] select-none bg-paper outline-none"
    >
      <div ref={stage} className="absolute inset-0" />

      {!ready && (
        <p className="absolute inset-0 flex items-center justify-center font-mono text-sm text-muted" aria-live="polite">
          Warming up the soldering iron…
        </p>
      )}

      {/* top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3 sm:p-5">
        <div className="pointer-events-auto rounded-2xl border-2 border-ink bg-paper px-3 py-2 shadow-[4px_4px_0_#141414] sm:px-4 sm:py-3">
          <p className="font-display text-base font-extrabold leading-tight sm:text-lg">Aadvik’s workbench</p>
          <button type="button" onClick={() => setHelp((h) => !h)} className="mt-0.5 font-mono text-[11px] text-muted underline-offset-2 hover:underline">
            {help ? 'hide controls' : 'show controls'}
          </button>
          {help && (
            <ul className="mt-2 hidden space-y-0.5 font-mono text-[11px] leading-5 text-ink/80 [@media(pointer:fine)]:block">
              <li>
                <b>Arrows / WASD</b> drive
              </li>
              <li>
                <b>Shift</b> boost · <b>Space</b> jump
              </li>
              <li>
                <b>H</b> horn · <b>R</b> reset · <b>M</b> mute
              </li>
              <li>
                <b>Enter</b> open project · <b>Esc</b> leave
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
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-12 items-center gap-2 rounded-full border-2 border-ink bg-ink px-5 font-semibold text-paper transition-transform hover:-translate-y-0.5"
          >
            <span className="hidden sm:inline">Back to the site</span>
            <span className="sm:hidden">Exit</span>
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      </div>

      {/* toast */}
      <div className="pointer-events-none absolute inset-x-0 top-24 flex justify-center px-4" aria-live="polite">
        {toast && <p className="enter rounded-full border-2 border-ink bg-lime px-5 py-2 font-display text-lg font-extrabold shadow-[4px_4px_0_#141414]">{toast}</p>}
      </div>

      {/* minimap */}
      <div className="pointer-events-none absolute right-3 top-20 sm:bottom-5 sm:right-5 sm:top-auto">
        <Minimap stateRef={stateRef} />
      </div>

      {/* zone card */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-3 pb-44 sm:justify-start sm:p-5 [@media(pointer:fine)]:pb-5" aria-live="polite">
        {zone && (
          <div className="enter pointer-events-auto w-full max-w-md rounded-2xl border-2 border-ink bg-paper p-3 shadow-[5px_5px_0_#FF5B23] sm:p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">{zone.kicker}</p>
            <p className="mt-1 font-display text-xl font-extrabold leading-tight sm:text-2xl">{zone.title}</p>
            <p className="mt-2 hidden text-sm leading-relaxed text-ink/80 sm:block">{zone.blurb}</p>
            {zone.id === 'echosafe' && echo ? (
              <p className="mt-2 rounded-lg bg-ink px-3 py-2 font-mono text-[11px] text-paper sm:text-[12px]">
                heard by {echo.order.map((n, i) => (i ? ` → ${n} +${echo.delays[i].toFixed(2)}ms` : n)).join('')}
                <br />
                <span className="text-signal">buzz {echo.nearest} motor</span>
              </p>
            ) : (
              <p className="mt-1.5 font-mono text-[11px] text-muted sm:mt-2 sm:text-[12px]">{zone.hint}</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {zone.anchor && (
                <button type="button" onClick={() => go(zone.anchor)} className="btn btn-solid min-h-[44px] px-5 text-sm">
                  {zone.kicker === 'Mini-game' ? 'See more on the site' : 'Open on the site'} <span aria-hidden="true">→</span>
                </button>
              )}
              {zone.links &&
                zone.links.map((l) => (
                  <a
                    key={l.label}
                    href={l.href}
                    target={l.href.startsWith('mailto') ? undefined : '_blank'}
                    rel="noopener noreferrer"
                    className="btn btn-outline min-h-[44px] px-4 text-sm"
                  >
                    {l.label}
                  </a>
                ))}
            </div>
          </div>
        )}
      </div>

      {/* touch controls */}
      <div className="[@media(pointer:fine)]:hidden">
        <div
          ref={pad}
          aria-hidden="true"
          className="absolute bottom-6 left-5 h-32 w-32 touch-none rounded-full border-2 border-ink/30 bg-ink/5"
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
      </div>
    </div>,
    target
  )
}
