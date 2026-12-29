import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// Full-screen "drive around my work" mode. Loaded only when opened.
// Keyboard: arrows or WASD to drive, Space to brake, Esc to leave.
// Touch: drag the round pad in the corner.

export default function DriveMode({ fonts, onClose }) {
  const stage = useRef(null)
  const sceneRef = useRef(null)
  const dialog = useRef(null)
  const pad = useRef(null)
  const [near, setNear] = useState(null)
  const [ready, setReady] = useState(false)
  const [knob, setKnob] = useState({ x: 0, y: 0 })

  const go = (anchor) => {
    onClose()
    // let the overlay unmount before jumping
    setTimeout(() => {
      window.location.hash = anchor
    }, 30)
  }

  useEffect(() => {
    let disposed = false
    let api = null
    import('./BoardScene').then(({ createBoardScene }) => {
      if (disposed || !stage.current) return
      api = createBoardScene(stage.current, { mode: 'drive', fonts, photoUrl: '/_next/image?url=%2FAadvik.jpeg&w=640&q=80', onNear: setNear })
      sceneRef.current = api
      setReady(true)
    })
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.current && dialog.current.focus()
    return () => {
      disposed = true
      document.body.style.overflow = prevOverflow
      api && api.dispose()
    }
  }, [fonts])

  // keyboard driving
  useEffect(() => {
    const keys = new Set()
    const apply = () => {
      const up = keys.has('ArrowUp') || keys.has('w') || keys.has('W')
      const down = keys.has('ArrowDown') || keys.has('s') || keys.has('S')
      const left = keys.has('ArrowLeft') || keys.has('a') || keys.has('A')
      const right = keys.has('ArrowRight') || keys.has('d') || keys.has('D')
      const brake = keys.has(' ')
      sceneRef.current &&
        sceneRef.current.setInput({ throttle: brake ? 0 : (up ? 1 : 0) - (down ? 1 : 0), steer: (right ? 1 : 0) - (left ? 1 : 0) })
    }
    const onDown = (e) => {
      if (e.key === 'Escape') return onClose()
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault()
      if (e.key === 'Enter' && near && document.activeElement === dialog.current) return go(near.anchor)
      keys.add(e.key)
      apply()
    }
    const onUp = (e) => {
      keys.delete(e.key)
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
  }, [onClose, near])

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
    sceneRef.current && sceneRef.current.setInput({ throttle: Math.abs(y) < 0.15 ? 0 : -y, steer: Math.abs(x) < 0.15 ? 0 : x })
  }
  const padEnd = () => {
    setKnob({ x: 0, y: 0 })
    sceneRef.current && sceneRef.current.setInput({ throttle: 0, steer: 0 })
  }

  return createPortal(
    <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Drive around Aadvik's projects" className="fixed inset-0 z-[70] bg-paper outline-none">
      <div ref={stage} className="absolute inset-0" />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 p-4 sm:p-6">
        <div className="pointer-events-auto rounded-2xl border-2 border-ink bg-paper px-3 py-2 shadow-[4px_4px_0_#141414] sm:px-4 sm:py-3">
          <p className="font-display text-base font-extrabold leading-tight sm:text-lg">Drive around my work</p>
          <p className="mt-1 hidden font-mono text-xs text-muted sm:block">Arrows or WASD to drive · Space to brake · Esc to leave</p>
          <p className="mt-1 font-mono text-xs text-muted sm:hidden">Drag the pad to drive</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto inline-flex h-12 items-center gap-2 rounded-full border-2 border-ink bg-ink px-5 font-semibold text-paper transition-transform hover:-translate-y-0.5"
        >
          <span className="hidden sm:inline">Back to the site</span>
          <span className="sm:hidden">Exit</span>
          <span aria-hidden="true">✕</span>
        </button>
      </div>

      {!ready && (
        <p className="absolute inset-0 flex items-center justify-center font-mono text-sm text-muted" aria-live="polite">
          Loading the board…
        </p>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-4 pb-44 sm:p-6 [@media(pointer:fine)]:pb-6" aria-live="polite">
        {near && (
          <div className="enter pointer-events-auto w-full max-w-sm rounded-2xl border-2 border-ink bg-paper p-4 shadow-[5px_5px_0_#FF5B23]">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">You pulled up to</p>
            <p className="mt-1 font-display text-2xl font-extrabold leading-tight">{near.name}</p>
            <p className="mt-1 text-sm text-ink/75">{near.blurb}</p>
            <button type="button" onClick={() => go(near.anchor)} className="btn btn-solid mt-3 min-h-[44px] px-5 text-sm">
              {near.id === 'about' ? 'Read about me' : 'Open this project'} <span aria-hidden="true">→</span>
            </button>
            <p className="mt-2 hidden font-mono text-[11px] text-muted sm:block">or press Enter</p>
          </div>
        )}
      </div>

      <div
        ref={pad}
        aria-hidden="true"
        className="absolute bottom-6 left-6 h-32 w-32 touch-none rounded-full border-2 border-ink/30 bg-ink/5 [@media(pointer:fine)]:hidden"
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
    </div>,
    document.getElementById('app-root') || document.body
  )
}
