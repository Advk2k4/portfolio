// The card that opens at each stop. It only summarises what the page sections below already say
// (same data files), and always links to the full section.

import { CASE_ORDER, openCase } from '../../lib/caseStudies'
import { experiences } from '../../lib/experience'
import { projects, projectTitle } from '../../lib/projects'
import { skillGroups } from '../../lib/skills'

const EMAIL = 'aadvikmishra7@gmail.com'
const row = 'border-t border-flood/15 py-2.5 first:border-t-0'
const meta = 'font-mono text-[11px] uppercase tracking-[0.1em] text-flood/65'

const step = 'min-h-[2.75rem] flex-1 rounded-full border border-flood/25 px-4 text-sm font-semibold hover:bg-flood/10 aria-disabled:opacity-40'

const CONTENT = {
  about: {
    title: 'Hi, I’m Aadvik.',
    more: 'Read more about me',
    body: () => (
      <>
        <p>I like the whole life of a device: picking the parts, laying out the board, writing the firmware, and training the model that runs on it.</p>
        <dl className="mt-4">
          <div className={row}><dt className={meta}>Degree</dt><dd>B.S. Computer Engineering, UMass Amherst, May 2026</dd></div>
          <div className={row}><dt className={meta}>Now</dt><dd>Volunteer AI software developer at MatchingDonors</dd></div>
          <div className={row}><dt className={meta}>Looking for</dt><dd>Entry-level roles in embedded systems, firmware, hardware, physical design, automation or applications engineering</dd></div>
        </dl>
      </>
    ),
  },
  echosafe: {
    title: 'EchoSafe',
    more: 'See the demo and build',
    body: () => (
      <>
        <p>A group senior design capstone: an ear-worn wearable designed to tell deaf and hard-of-hearing people what a sound was and where it came from. I built the sound classifier, PCBs and firmware.</p>
        <dl className="mt-4">
          <div className={row}><dt className={meta}>Classifier accuracy</dt><dd>97.6% on 1,059 labelled audio windows</dd></div>
          <div className={row}><dt className={meta}>Forward pass</dt><dd>About 3 ms on the ESP32-S3</dd></div>
        </dl>
      </>
    ),
  },
  work: {
    title: `${CASE_ORDER.length === 6 ? 'Six' : CASE_ORDER.length} featured projects`,
    more: `See all ${projects.length} projects`,
    to: 'projects',
    onMore: () => window.dispatchEvent(new Event('nrl-all-projects')),
    body: () => (
      <ul>
        {CASE_ORDER.map((id) => (
          <li key={id} className={row}>
            <button type="button" className="flex w-full items-baseline justify-between gap-4 text-left hover:underline" onClick={(e) => openCase(id, e.clientX, e.clientY)}>
              <span>{projectTitle(id)}</span>
              <span aria-hidden="true" className={meta}>Open</span>
            </button>
          </li>
        ))}
      </ul>
    ),
  },
  experience: {
    title: 'In the mirror',
    more: 'Read all my experience',
    body: ({ role, setRole }) => {
      const e = experiences[role]
      const last = experiences.length - 1
      return (
        <>
          <div aria-live="polite">
            <p className={meta}>Milestone {role + 1} of {experiences.length} · {e.period}</p>
            <h3 className="mt-2 text-xl font-semibold leading-tight">{e.title}</h3>
            <p className="text-flood/70">{e.company}</p>
          </div>
          <div className="mt-4 flex gap-2">
            <button type="button" className={step} aria-disabled={role === last} onClick={() => setRole(Math.min(last, role + 1))}>Further back</button>
            <button type="button" className={step} aria-disabled={role === 0} onClick={() => setRole(Math.max(0, role - 1))}>Closer to now</button>
          </div>
          <div aria-live="polite">
            <ul className="mt-4 space-y-2 text-[0.95rem]">
              {e.bullets.map((x) => <li key={x} className="border-l border-gold pl-3">{x}</li>)}
            </ul>
          </div>
        </>
      )
    },
  },
  skills: {
    title: 'Toolbox',
    more: 'See where I used each one',
    body: ({ drawer, setDrawer }) => (
      <ul>
        {skillGroups.map((g, i) => (
          <li key={g.name} className={row}>
            <button type="button" aria-expanded={drawer === i} aria-controls={`drawer-${i}`} onClick={() => setDrawer(i)} className="flex min-h-[1.75rem] w-full items-baseline justify-between gap-4 text-left hover:underline">
              <span className={drawer === i ? 'font-semibold' : ''}>{g.name}</span>
              <span aria-hidden="true" className={meta}>{drawer === i ? 'Open' : `Drawer ${i + 1}`}</span>
            </button>
            <p id={`drawer-${i}`} hidden={drawer !== i} className="pb-1 pt-1 text-flood/80">{g.skills.map((s) => s.name + (s.course ? ' (coursework)' : '')).join(', ')}</p>
          </li>
        ))}
      </ul>
    ),
  },
  contact: {
    title: 'Get in touch',
    more: 'Go to contact',
    body: () => (
      <ul>
        <li className={row}><a className="break-all hover:underline" href={`mailto:${EMAIL}`}>{EMAIL}</a></li>
        <li className={row}><a className="hover:underline" href="https://www.linkedin.com/in/aadvikm" target="_blank" rel="noopener noreferrer">LinkedIn</a></li>
        <li className={row}><a className="hover:underline" href="https://github.com/Advk2k4" target="_blank" rel="noopener noreferrer">GitHub</a></li>
        <li className={row}><a className="hover:underline" href="/AadvikMishra_Resume.pdf" target="_blank" rel="noopener noreferrer">Resume (PDF)</a></li>
      </ul>
    ),
  },
}

export default function StopPanel({ id, onClose, panelRef, ...state }) {
  const c = CONTENT[id]
  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-label={c.title}
      className="on-dark hero-panel flex flex-col rounded-[1.5rem] border border-flood/15 bg-shack/90 text-flood outline-none backdrop-blur-md"
    >
      <div className="flex items-start justify-between gap-4 px-6 pt-5">
        <h2 className="font-display text-4xl leading-none">{c.title}</h2>
        <button type="button" onClick={onClose} className="-mr-2 -mt-1 min-h-[2.75rem] rounded-full border border-flood/25 px-4 text-sm hover:bg-flood/10">
          Back
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 leading-snug">{c.body(state)}</div>
      <a href={`#${c.to || id}`} onClick={c.onMore} className="border-t border-flood/15 px-6 py-4 font-semibold hover:underline">
        {c.more} <span aria-hidden="true">↓</span>
      </a>
    </section>
  )
}
