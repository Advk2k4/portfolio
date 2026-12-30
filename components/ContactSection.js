import { useState } from 'react'

const EMAIL = 'aadvikmishra7@gmail.com'

const OTHER = [
  { label: 'LinkedIn', value: 'linkedin.com/in/aadvikm', href: 'https://www.linkedin.com/in/aadvikm' },
  { label: 'GitHub', value: 'github.com/advk2k4', href: 'https://github.com/Advk2k4' },
  { label: 'Resume', value: 'Download the PDF', href: '/AadvikMishra_Resume.pdf' },
]

function CopyEmail() {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL)
      setDone(true)
      window.setTimeout(() => setDone(false), 2000)
    } catch (e) {
      // clipboard blocked: the address is on screen to select by hand
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-flood/30 px-5 text-sm font-semibold text-flood transition-colors hover:border-flood hover:text-white"
    >
      {done ? 'Copied' : 'Copy email'}
      <span className="sr-only" aria-live="polite">
        {done ? 'Email address copied' : ''}
      </span>
    </button>
  )
}

export default function ContactSection() {
  return (
    <section id="contact" className="on-dark bg-navy py-24 text-flood sm:py-32">
      <div className="wrap">
        <p className="kicker text-flood/60">
          <span className="text-volt-lit">06</span> Contact
        </p>
        <h2 className="mt-4 font-display text-[clamp(3rem,9vw,7.5rem)] leading-[0.9] tracking-[-0.02em]">
          End of the loop.
          <br />
          <span className="italic text-flood/80">Let’s talk.</span>
        </h2>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-flood/80">
          I’m looking for entry-level roles in embedded systems, firmware, hardware, physical design, automation
          or applications engineering. Email is the fastest way to reach me.
        </p>

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <a
            href={`mailto:${EMAIL}`}
            className="group inline-flex max-w-full items-center gap-4 rounded-full bg-flood py-4 pl-6 pr-4 text-shack transition-colors duration-300 hover:bg-white sm:pl-8"
          >
            <span className="break-all font-display text-2xl sm:text-4xl">{EMAIL}</span>
            <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-shack text-flood transition-transform duration-300 group-hover:translate-x-1">
              →
            </span>
          </a>
          <CopyEmail />
        </div>

        <ul className="mt-14 grid border-t border-flood/15 sm:grid-cols-3">
          {OTHER.map((l) => (
            <li key={l.label} className="border-b border-flood/15 sm:border-b-0 sm:border-r sm:last:border-r-0">
              <a
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-[96px] flex-col justify-center py-5 sm:px-5 sm:first:pl-0"
              >
                <span className="font-mono text-xs uppercase tracking-[0.14em] text-flood/55">{l.label}</span>
                <span className="mt-1 text-lg font-semibold">
                  {l.value}{' '}
                  <span aria-hidden="true" className="inline-block text-volt-lit transition-transform group-hover:translate-x-1">
                    →
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
