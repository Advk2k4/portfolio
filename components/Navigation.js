import { useEffect, useState } from 'react'
import usePlainView from '../lib/usePlainView'

const NAV = [
  { id: 'work', label: 'Work' },
  { id: 'experience', label: 'Experience' },
  { id: 'about', label: 'About' },
  { id: 'personal', label: 'Personal' },
  { id: 'contact', label: 'Contact' },
]

function PlainToggle({ plain, toggle, className = '' }) {
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={plain}
      className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-3 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors ${className}`}
    >
      <span aria-hidden="true" className={`relative h-4 w-7 rounded-full border transition-colors ${plain ? 'border-volt bg-volt' : 'border-current'}`}>
        <span className={`absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full transition-[left] duration-300 ${plain ? 'left-[13px] bg-white' : 'left-[2px] bg-current'}`} />
      </span>
      Plain view
    </button>
  )
}

export default function Navigation() {
  const [active, setActive] = useState('home')
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [plain, toggle] = usePlainView()

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    const sections = ['home', ...NAV.map((n) => n.id)].map((id) => document.getElementById(id)).filter(Boolean)
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' }
    )
    sections.forEach((s) => io.observe(s))
    return () => {
      window.removeEventListener('scroll', onScroll)
      io.disconnect()
    }
  }, [plain])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-6">
      <nav
        aria-label="Main"
        className={`mx-auto flex max-w-wrap items-center justify-between rounded-full border border-ink/10 py-1.5 pl-5 pr-1.5 transition-[background-color,box-shadow] duration-500 ${
          scrolled ? 'bg-paper/85 shadow-[0_8px_30px_rgba(17,17,20,0.06)] backdrop-blur-md' : 'bg-paper'
        }`}
      >
        <a href="#home" className="font-display text-[22px] leading-none tracking-[-0.01em]" aria-label="Aadvik Mishra, back to top">
          Aadvik Mishra
        </a>

        <ul className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <li key={n.id}>
              <a
                href={`#${n.id}`}
                aria-current={active === n.id ? 'true' : undefined}
                className={`relative inline-flex min-h-[40px] items-center px-3 text-[15px] transition-colors ${active === n.id ? 'text-ink' : 'text-ink/65 hover:text-ink'}`}
              >
                {n.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-3 bottom-1.5 h-px origin-left bg-volt transition-transform duration-500 ${active === n.id ? 'scale-x-100' : 'scale-x-0'}`}
                />
              </a>
            </li>
          ))}
        </ul>

        <div className="hidden items-center gap-1 md:flex">
          <PlainToggle plain={plain} toggle={toggle} className="text-ink/60 hover:text-ink" />
          <a href="/AadvikMishra_Resume.pdf" target="_blank" rel="noopener noreferrer" className="btn btn-solid min-h-[40px] px-5 text-sm">
            Resume
          </a>
        </div>

        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink text-paper md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            {open ? (
              <path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            ) : (
              <path d="M3 7h14M3 13h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </nav>

      {open && (
        <div id="mobile-menu" className="on-dark fixed inset-0 top-0 -z-10 flex flex-col overscroll-contain bg-navy px-6 pb-10 pt-24 text-flood md:hidden">
          <ul className="flex flex-col gap-1">
            {NAV.map((n, i) => (
              <li key={n.id} className="enter" style={{ '--d': `${i * 40}ms` }}>
                <a href={`#${n.id}`} onClick={() => setOpen(false)} className="flex min-h-[56px] items-center font-display text-5xl">
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-auto flex flex-col gap-3">
            <PlainToggle plain={plain} toggle={toggle} className="self-start text-flood/80" />
            <a href="/AadvikMishra_Resume.pdf" target="_blank" rel="noopener noreferrer" className="btn bg-flood text-shack">
              Resume
            </a>
          </div>
        </div>
      )}
    </header>
  )
}
