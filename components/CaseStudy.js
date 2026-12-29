import { useCallback, useEffect, useRef, useState } from 'react'
import { projects } from '../lib/projects'
import { CASE_STUDIES, CASE_ORDER } from '../lib/caseStudies'
import { VISUALS } from './ProjectVisuals'

// Case-study panel. Opens from a project card or a 3D pit-stop sign with a circle wipe that grows
// from the click, slides over the right side of the screen so the stage (and its model) stays in
// view on the left, and has its own URL (#case-<id>) so it can be shared. Esc, the backdrop or the
// close button close it and focus returns to whatever opened it.

const LEAN = 'cubic-bezier(0.65, 0, 0.25, 1)'
const byId = Object.fromEntries(projects.map((p) => [p.id, p]))

// render "[CONFIRM: ...]" as a visible dashed placeholder tag
function Text({ children }) {
  const parts = String(children).split(/(\[CONFIRM:[^\]]*\])/g)
  return parts.map((p, i) =>
    p.startsWith('[CONFIRM') ? (
      <span key={i} className="mx-0.5 inline rounded-md border border-dashed border-gold-ink/60 bg-gold/10 px-1.5 py-0.5 font-mono text-[12px] text-gold-ink">
        {p}
      </span>
    ) : (
      <span key={i}>{p}</span>
    )
  )
}

export default function CaseStudy() {
  const [id, setId] = useState(null)
  const [shown, setShown] = useState(false)
  const origin = useRef({ x: null, y: null })
  const opener = useRef(null)
  const panel = useRef(null)
  const closeBtn = useRef(null)

  const show = useCallback((next, x, y) => {
    if (!CASE_STUDIES[next]) return
    origin.current = { x, y }
    if (!opener.current) opener.current = document.activeElement
    setShown(false)
    setId(next)
    if (window.location.hash !== `#case-${next}`) history.pushState(null, '', `#case-${next}`)
  }, [])

  const close = useCallback(() => {
    setShown(false)
    setId(null)
    if (window.location.hash.startsWith('#case-')) history.replaceState(null, '', window.location.pathname + window.location.search)
    const el = opener.current
    opener.current = null
    if (el && el.focus) el.focus({ preventScroll: true })
  }, [])

  // open from buttons / 3D signs, and from the URL
  useEffect(() => {
    const onOpen = (e) => show(e.detail.id, e.detail.x, e.detail.y)
    const fromHash = () => {
      const m = window.location.hash.match(/^#case-([\w-]+)$/)
      if (m && CASE_STUDIES[m[1]]) show(m[1], null, null)
      else if (!m) {
        setShown(false)
        setId(null)
      }
    }
    window.addEventListener('nrl-open-case', onOpen)
    window.addEventListener('popstate', fromHash)
    fromHash()
    return () => {
      window.removeEventListener('nrl-open-case', onOpen)
      window.removeEventListener('popstate', fromHash)
    }
  }, [show])

  // after mount: run the wipe, lock the page, trap focus
  useEffect(() => {
    if (!id) return undefined
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
    const prevOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    closeBtn.current && closeBtn.current.focus({ preventScroll: true })
    if (panel.current) panel.current.scrollTop = 0
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation() // don't also end a ride underneath
        close()
        return
      }
      if (e.key !== 'Tab' || !panel.current) return
      const f = panel.current.querySelectorAll('a[href], button:not([disabled])')
      if (!f.length) return
      const first = f[0]
      const last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(raf)
      document.documentElement.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKey)
    }
  }, [id, close])

  if (!id) return null
  const p = byId[id]
  const c = CASE_STUDIES[id]
  const Visual = VISUALS[p.visual]
  const n = CASE_ORDER.indexOf(id)
  const prev = CASE_ORDER[(n - 1 + CASE_ORDER.length) % CASE_ORDER.length]
  const next = CASE_ORDER[(n + 1) % CASE_ORDER.length]

  // circle wipe from the click (in the panel's own coordinates), or from its top-left corner
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440
  const panelW = vw >= 768 ? Math.min(760, vw * 0.6) : vw
  const ox = origin.current.x == null ? 0 : origin.current.x - (vw - panelW)
  const oy = origin.current.y == null ? 0 : origin.current.y
  const clip = shown ? `circle(150% at ${ox}px ${oy}px)` : `circle(0px at ${ox}px ${oy}px)`

  return (
    <div className="fixed inset-0 z-[70]" role="presentation">
      <button
        type="button"
        aria-label="Close case study"
        tabIndex={-1}
        onClick={close}
        className={`absolute inset-0 h-full w-full cursor-default bg-navy/35 transition-opacity duration-500 ${shown ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="case-title"
        className="absolute inset-y-0 right-0 w-full overflow-y-auto overscroll-contain bg-paper text-ink md:w-[min(760px,60vw)] md:rounded-l-[28px]"
        style={{ clipPath: clip, transition: `clip-path 0.8s ${LEAN}` }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-ink/10 bg-paper/90 px-5 py-3 backdrop-blur sm:px-8">
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
            {/* the relay: a small indicator that clicks on as the panel opens */}
            <span aria-hidden="true" className={`h-2 w-2 rounded-full transition-colors duration-150 ${shown ? 'bg-volt shadow-[0_0_10px_#2F6BFF]' : 'bg-ink/20'}`} />
            Case study {String(n + 1).padStart(2, '0')} / {String(CASE_ORDER.length).padStart(2, '0')}
          </p>
          <button
            ref={closeBtn}
            type="button"
            onClick={close}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-cream"
          >
            Close <span aria-hidden="true">✕</span>
          </button>
        </div>

        <article className="px-5 pb-16 pt-8 sm:px-8">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted">{p.meta}</p>
          <h2 id="case-title" className="mt-2 font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-[0.95] tracking-[-0.02em]">
            {p.title}
          </h2>

          {Visual && (
            <div className="relative mt-7 aspect-[16/9] overflow-hidden rounded-t-[999px] rounded-b-2xl bg-ink" aria-hidden="true">
              <Visual />
            </div>
          )}

          <dl className="mt-10 space-y-8">
            {[
              ['The problem', c.problem],
              ['My part', c.part],
            ].map(([k, v]) => (
              <div key={k} className="grid gap-2 sm:grid-cols-[9rem_1fr] sm:gap-6">
                <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted sm:pt-1">{k}</dt>
                <dd className="text-[17px] leading-relaxed text-ink/85">
                  <Text>{v}</Text>
                </dd>
              </div>
            ))}
            <div className="grid gap-2 sm:grid-cols-[9rem_1fr] sm:gap-6">
              <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted sm:pt-1">Decisions</dt>
              <dd>
                <ol className="space-y-3">
                  {c.decisions.map((d, i) => (
                    <li key={d} className="flex gap-3 text-[16px] leading-relaxed text-ink/85">
                      <span className="mt-0.5 font-mono text-xs text-volt-ink">{String(i + 1).padStart(2, '0')}</span>
                      <span>
                        <Text>{d}</Text>
                      </span>
                    </li>
                  ))}
                </ol>
              </dd>
            </div>
            <div className="grid gap-2 sm:grid-cols-[9rem_1fr] sm:gap-6">
              <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted sm:pt-1">Result</dt>
              <dd className="font-display text-[26px] leading-snug">
                <Text>{c.result}</Text>
              </dd>
            </div>
            <div className="grid gap-2 sm:grid-cols-[9rem_1fr] sm:gap-6">
              <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted sm:pt-1">Built with</dt>
              <dd>
                <ul className="flex flex-wrap gap-1.5">
                  {p.tags.map((t) => (
                    <li key={t} className="chip border-ink/20 text-ink/80">
                      {t}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          </dl>

          {p.links.length > 0 && (
            <div className="mt-10 flex flex-wrap gap-3">
              {p.links.map((l) => (
                <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="btn btn-solid">
                  {l.label} <span aria-hidden="true">↗</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ))}
            </div>
          )}

          <nav aria-label="More case studies" className="mt-14 grid grid-cols-2 gap-3 border-t border-ink/10 pt-6">
            <button type="button" onClick={() => show(prev, null, null)} className="group rounded-2xl p-3 text-left hover:bg-cream">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">← Previous</span>
              <span className="mt-1 block font-display text-xl leading-tight">{byId[prev].title}</span>
            </button>
            <button type="button" onClick={() => show(next, null, null)} className="group rounded-2xl p-3 text-right hover:bg-cream">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">Next →</span>
              <span className="mt-1 block font-display text-xl leading-tight">{byId[next].title}</span>
            </button>
          </nav>
        </article>
      </div>
    </div>
  )
}
