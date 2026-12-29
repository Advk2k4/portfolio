import Image from 'next/image'

const STATS = [
  { value: '97.6%', label: 'accuracy of the EchoSafe sound classifier on 1,059 labelled audio windows' },
  { value: '5', label: 'custom KiCad PCBs designed for EchoSafe' },
  { value: '2', label: 'hackathon wins, at HackUMass X and HackHer413' },
  { value: '80+', label: 'students mentored as an ECE course assistant' },
]

const FACTS = [
  { label: 'Degree', value: 'B.S. Computer Engineering, UMass Amherst, May 2026' },
  { label: 'Honors', value: 'Chancellor’s Award; Dean’s List, Fall 2024 to Fall 2025' },
  { label: 'Coursework', value: 'VLSI Design, Embedded Systems, Digital Systems, Computer Architecture, Signals & Systems' },
  { label: 'Now', value: 'Volunteer AI software developer at MatchingDonors' },
  { label: 'Looking for', value: 'Entry-level roles in embedded systems, firmware, hardware, physical design, automation or applications engineering' },
  { label: 'Off the clock', value: 'Riding my Royal Enfield Goan Classic 350 (Shack Black) and watching Real Madrid' },
]

export default function AboutSection() {
  return (
    <section id="about" className="on-dark relative overflow-hidden bg-navy py-24 text-flood sm:py-32">
      {/* floodlight wash from the tunnel exit */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 h-[42rem] w-[42rem] rounded-full bg-[radial-gradient(closest-side,rgba(255,243,214,0.16),transparent)]" />
      <div className="wrap relative">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_1fr] lg:gap-20">
          <div>
            <p className="kicker text-flood/60">
              About · out of the tunnel
            </p>
            <h2 className="mt-3 font-display text-[clamp(2.75rem,6vw,5rem)] leading-[0.95] tracking-[-0.02em] text-white">
              Hi, I’m Aadvik.
            </h2>
            <div className="mt-8 space-y-5 text-lg leading-relaxed text-flood/85">
              <p>
                I graduated from UMass Amherst in May 2026 with a B.S. in Computer Engineering. I like the whole
                life of a device: picking the parts, laying out the board, bringing it up on the bench, writing
                the firmware, and training the model that runs on it. My favorite build so far is EchoSafe, a group
                capstone: an ear-worn wearable that tells deaf and hard-of-hearing people what a sound was and
                where it came from. I built its sound classifier, PCBs and firmware.
              </p>
              <p>
                Python and Java are my strongest languages, and I write C and C++ for microcontrollers. I have
                taken chips from RTL to layout in Cadence and Synopsys tools, built ML pipelines, and shipped web
                apps at hackathons, two of which won awards.
              </p>
              <p>
                Right now I’m volunteering as an AI software developer at MatchingDonors, building an outreach
                tool that keeps a human in charge of every message, and looking for my first full-time role.
                Embedded and hardware are home base, but I’m just as happy writing software.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-8">
          {/* the portrait in the tunnel mouth: a white arch with a thin gold trim */}
          <div className="relative mx-auto w-[min(72vw,300px)] lg:mx-0 lg:self-end">
            <div className="rounded-t-[999px] border border-gold/70 p-2.5">
              <div className="rounded-t-[999px] bg-madrid p-3 pb-0">
                <div className="relative aspect-[4/5] overflow-hidden rounded-t-[999px] bg-cream">
                  <Image src="/Aadvik.jpeg" alt="Portrait of Aadvik Mishra" fill sizes="(max-width: 768px) 60vw, 280px" className="object-cover" />
                </div>
              </div>
            </div>
            <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-flood/50">Floodlights on</p>
          </div>
          <dl className="rounded-[1.75rem] border border-flood/15 bg-white/[0.03]">
            {FACTS.map((f, i) => (
              <div key={f.label} className={`grid gap-1 p-5 sm:grid-cols-[8rem_1fr] sm:gap-4 ${i ? 'border-t border-flood/10' : ''}`}>
                <dt className="font-mono text-xs uppercase tracking-[0.14em] text-flood/60">{f.label}</dt>
                <dd className="font-medium text-white">{f.value}</dd>
              </div>
            ))}
          </dl>
          </div>
        </div>

        <dl className="mt-16 grid grid-cols-2 gap-x-6 gap-y-8 border-t border-flood/15 pt-10 lg:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.value}>
              <dt className="font-display text-5xl tabular-nums text-white sm:text-6xl">{s.value}</dt>
              <dd className="mt-2 max-w-[15rem] text-sm leading-snug text-flood/65">{s.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
