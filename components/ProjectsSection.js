import { useEffect, useState } from 'react'
import Image from 'next/image'
import { CATEGORIES, CATEGORY_STYLE, projects } from '../lib/projects'
import { VISUALS } from './ProjectVisuals'
import { CASE_ORDER, hasCase, openCase } from '../lib/caseStudies'

function ProjectCard({ project, big }) {
  const cat = CATEGORY_STYLE[project.category]
  const Visual = VISUALS[project.visual]
  return (
    <article
      id={`p-${project.id}`}
      className={`group flex scroll-mt-28 flex-col overflow-hidden rounded-[1.75rem] border border-ink/15 bg-paper transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 target:border-volt ${
        big ? 'lg:col-span-3' : 'lg:col-span-2'
      }`}
    >
      <div className={`relative overflow-hidden border-b border-ink/10 ${big ? 'aspect-[16/9]' : 'aspect-[16/10]'} ${project.contain ? 'bg-cream' : 'bg-ink'}`}>
        {Visual ? (
          <Visual />
        ) : (
          <Image
            src={project.visual}
            alt={`${project.title} screenshot`}
            fill
            sizes={big ? '(max-width: 1024px) 100vw, 50vw' : '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw'}
            className={`transition-transform duration-500 ease-out group-hover:scale-[1.03] ${project.contain ? 'object-contain p-10' : 'object-cover'}`}
          />
        )}
        <span className={`absolute left-4 top-4 rounded-full border border-ink/15 px-3 py-1 font-mono text-[11px] font-semibold ${cat.bg} ${cat.text}`}>
          {cat.label}
        </span>
        {project.award && (
          <span className="absolute bottom-4 left-4 rounded-full border border-ink/15 bg-lime px-3 py-1 font-mono text-[11px] font-semibold text-ink">
            🏆 {project.award}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-6">
        <p className="font-mono text-xs text-muted">{project.meta}</p>
        <h3 className={`mt-2 font-display leading-tight ${big ? 'text-[34px]' : 'text-[28px]'}`}>{project.title}</h3>
        <p className="mt-3 text-[15px] leading-relaxed text-ink/80">{project.blurb}</p>
        <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Built with">
          {project.tags.map((t) => (
            <li key={t} className="chip border-ink/20 text-ink/80">
              {t}
            </li>
          ))}
        </ul>
        {(project.links.length > 0 || hasCase(project.id)) && (
          <div className="mt-auto flex flex-wrap items-center gap-x-5 pt-5">
            {hasCase(project.id) && (
              <button
                type="button"
                onClick={(e) => openCase(project.id, e.clientX || null, e.clientY || null)}
                className="btn btn-solid min-h-[44px] px-5 text-sm"
              >
                Read the case study <span aria-hidden="true">→</span>
              </button>
            )}
            {project.links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="link-draw inline-flex min-h-[44px] items-center text-sm font-semibold"
              >
                {l.label} <span aria-hidden="true">&nbsp;↗</span>
                <span className="sr-only"> for {project.title} (opens in a new tab)</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </article>
  )
}

// Two scopes, so every count on the page agrees: "Selected work" is the six projects with full case
// studies (the drawer counts "Case study 1 of 6"), "Full archive" is every project in lib/projects.js.
const SELECTED = projects.filter((p) => hasCase(p.id))
const SCOPES = [
  { id: 'selected', label: 'Selected work', list: SELECTED },
  { id: 'archive', label: 'Full archive', list: projects },
]

export default function ProjectsSection() {
  const [scope, setScope] = useState('selected')
  const [filter, setFilter] = useState('all')

  // When another section links to a card (#p-...), make sure it is visible.
  useEffect(() => {
    const onHash = () => {
      if (!window.location.hash.startsWith('#p-')) return
      setScope('archive')
      setFilter('all')
    }
    onHash()
    // the hero's "See all projects" link opens the full archive
    const onAll = () => {
      setScope('archive')
      setFilter('all')
    }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('nrl-all-projects', onAll)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('nrl-all-projects', onAll)
    }
  }, [])

  const pool = SCOPES.find((x) => x.id === scope).list
  // case studies first (hardware, VLSI, ML), in case-study order, then everything else
  const rank = (p) => (hasCase(p.id) ? CASE_ORDER.indexOf(p.id) : 100)
  const shown = pool.filter((p) => filter === 'all' || p.category === filter).sort((a, b) => rank(a) - rank(b))
  const cats = CATEGORIES.map((c) => ({ ...c, count: c.id === 'all' ? pool.length : pool.filter((p) => p.category === c.id).length })).filter((c) => c.count > 0)

  const pill = (on) =>
    `inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink/15 px-4 text-sm font-semibold transition-[transform,background-color,color] duration-150 hover:-translate-y-0.5 ${on ? 'bg-ink text-paper' : 'bg-paper'}`

  return (
    <section id="projects" className="bg-paper py-24 sm:py-32">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="kicker text-muted">
              <span className="text-volt-ink">03</span> Work
            </p>
            <h2 className="mt-3 font-display text-[clamp(2.75rem,6vw,5rem)] leading-[0.95] tracking-[-0.02em]">
              Boards, chips and models
            </h2>
            <p className="mt-4 max-w-xl text-lg text-ink/75">
              {SELECTED.length} selected projects with full case studies. The full archive has all {projects.length}, from hackathon builds to semester-long work.
            </p>
          </div>
          <a href="https://github.com/Advk2k4" target="_blank" rel="noopener noreferrer" className="btn btn-outline">
            All repos on GitHub ↗
          </a>
        </div>

        <div className="mt-10 flex flex-wrap gap-2" role="group" aria-label="Which projects">
          {SCOPES.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={scope === x.id}
              onClick={() => {
                setScope(x.id)
                setFilter('all')
              }}
              className={pill(scope === x.id)}
            >
              {x.label}
              <span className={`font-mono text-xs ${scope === x.id ? 'text-paper/60' : 'text-muted'}`}>{x.list.length}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter by field">
          {cats.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={filter === c.id}
              onClick={() => setFilter(c.id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-3 text-sm transition-colors ${filter === c.id ? 'bg-cream font-semibold text-ink' : 'text-ink/70 hover:text-ink'}`}
            >
              {c.label}
              <span className="font-mono text-xs text-muted">{c.count}</span>
            </button>
          ))}
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-6">
          {shown.map((p, i) => (
            <ProjectCard key={p.id} project={p} big={i < 2} />
          ))}
        </div>
      </div>
    </section>
  )
}
