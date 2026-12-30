import { experiences } from '../lib/experience'

export default function ExperienceSection() {
  return (
    <section id="experience" className="on-dark bg-navy py-24 text-white sm:py-32">
      <div className="wrap">
        <p className="kicker text-white/70">
          <span className="text-volt-lit">04</span> Experience
        </p>
        <h2 className="mt-3 font-display text-[clamp(2.5rem,6vw,4.75rem)] font-extrabold leading-[0.95] tracking-[-0.03em]">
          Where I’ve worked
        </h2>

        <ol className="mt-14 divide-y-2 divide-white/20 border-y-2 border-white/20">
          {experiences.map((exp) => (
            <li key={exp.title} className="group grid gap-4 py-8 md:grid-cols-[14rem_1fr] md:gap-10">
              <div>
                <p className="font-mono text-sm text-lime">{exp.period}</p>
                {exp.current && (
                  <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-lime px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#2BB24C]" />
                    Now
                  </span>
                )}
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold sm:text-3xl">{exp.title}</h3>
                <p className="mt-1 text-white/75">{exp.company}</p>
                <ul className="mt-4 space-y-2">
                  {exp.bullets.map((b) => (
                    <li key={b} className="flex gap-3 leading-relaxed text-white/90">
                      <span aria-hidden="true" className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
