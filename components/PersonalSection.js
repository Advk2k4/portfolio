import { PERSONAL, POETS, DECK } from '../lib/personal'

// Personal pit lane. Stage 2 version: plain and readable; Stage 4 brings the garage and cafe scenes.
export default function PersonalSection() {
  return (
    <section id="personal" className="bg-paper py-24 sm:py-32">
      <div className="wrap">
        <p className="kicker text-muted">
          <span className="text-volt-ink">06</span> Personal
        </p>
        <h2 className="mt-4 max-w-3xl font-display text-[clamp(2.75rem,6vw,5rem)] leading-[0.95] tracking-[-0.02em]">
          Off the bench.
        </h2>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink/80">
          Mumbai and Thane are home; Amherst is where I build. A few things that fill the rest of the week.
        </p>

        <ul className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-ink/10 bg-ink/10 sm:grid-cols-2 lg:grid-cols-3">
          {PERSONAL.map((p) => (
            <li key={p.label} className="bg-paper p-6">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">{p.label}</p>
              <p className="mt-3 font-display text-2xl leading-snug">{p.title}</p>
              <p className="mt-2 text-[15px] leading-relaxed text-ink/75">{p.body}</p>
            </li>
          ))}
          <li className="bg-paper p-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">Poetry</p>
            <p className="mt-3 font-display text-2xl leading-snug">Hindi and Urdu poetry</p>
            <p className="mt-2 text-[15px] leading-relaxed text-ink/75">{POETS.join(', ')}.</p>
            {/* PLACEHOLDER: Aadvik chooses the couplet. Do not invent one. */}
            <p className="mt-4 rounded-xl border border-dashed border-ink/25 p-3 font-mono text-xs text-muted">
              [PLACEHOLDER: a couplet you choose]
            </p>
          </li>
          <li className="bg-paper p-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">Clash Royale deck</p>
            <ul className="mt-4 grid grid-cols-4 gap-2">
              {DECK.map((c) => (
                <li key={c} className="flex aspect-[3/4] items-end rounded-lg border border-ink/15 bg-cream p-1.5 text-[11px] font-semibold leading-tight">
                  {c}
                </li>
              ))}
            </ul>
          </li>
        </ul>
      </div>
    </section>
  )
}
