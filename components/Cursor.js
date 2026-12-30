import { useEffect, useRef } from 'react'

// Replaces the system cursor with one small circle (never both). It follows the pointer
// exactly, grows over things you can click, squeezes on press, and switches to a light
// outline over dark sections, and leaves a thin Signal Blue trail that fades in about half a
// second. Mouse-only; under reduced motion the normal cursor stays and there is no trail.

const TRAIL_MS = 500

const INTERACTIVE = 'a, button, [role="button"], label, summary, svg[role="img"]'

export default function Cursor() {
  const dot = useRef(null)
  const trail = useRef(null)

  useEffect(() => {
    const fine = window.matchMedia('(pointer: fine)').matches
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const el = dot.current
    if (!fine || reduce || !el) return

    const root = document.documentElement
    root.classList.add('custom-cursor')
    let x = 0
    let y = 0
    let raf = 0
    // trail: recent pointer positions, drawn on one canvas only while there is something to fade
    const cv = trail.current
    const g = cv.getContext('2d')
    const pts = []
    let traf = 0
    const fit = () => {
      const r = Math.min(window.devicePixelRatio || 1, 2)
      cv.width = window.innerWidth * r
      cv.height = window.innerHeight * r
      g.setTransform(r, 0, 0, r, 0, 0)
    }
    fit()
    window.addEventListener('resize', fit)
    const draw = () => {
      traf = 0
      const now = performance.now()
      while (pts.length && now - pts[0].t > TRAIL_MS) pts.shift()
      g.clearRect(0, 0, window.innerWidth, window.innerHeight)
      g.lineCap = 'round'
      for (let i = 1; i < pts.length; i++) {
        const k = 1 - (now - pts[i].t) / TRAIL_MS
        g.strokeStyle = `rgba(47, 107, 255, ${0.55 * k})`
        g.lineWidth = 0.5 + 2 * k
        g.beginPath()
        g.moveTo(pts[i - 1].x, pts[i - 1].y)
        g.lineTo(pts[i].x, pts[i].y)
        g.stroke()
      }
      if (pts.length) traf = requestAnimationFrame(draw)
    }

    const paint = () => {
      raf = 0
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`
    }
    const onMove = (e) => {
      if (e.pointerType !== 'mouse') return
      x = e.clientX
      y = e.clientY
      el.dataset.visible = 'true'
      const t = e.target
      el.dataset.hover = t.closest && t.closest(INTERACTIVE) ? 'true' : 'false'
      el.dataset.dark = t.closest && t.closest('.on-dark') ? 'true' : 'false'
      if (!raf) raf = requestAnimationFrame(paint)
      pts.push({ x, y, t: performance.now() })
      if (!traf) traf = requestAnimationFrame(draw)
    }
    const onDown = () => (el.dataset.down = 'true')
    const onUp = () => (el.dataset.down = 'false')
    const onLeave = () => (el.dataset.visible = 'false')

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    root.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(raf)
      cancelAnimationFrame(traf)
      window.removeEventListener('resize', fit)
      root.classList.remove('custom-cursor')
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      root.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return (
    <>
      <canvas ref={trail} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[79] h-full w-full" />
      <div ref={dot} aria-hidden="true" className="cursor-dot" data-visible="false">
        <span />
      </div>
    </>
  )
}
