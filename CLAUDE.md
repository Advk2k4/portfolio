# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Start dev server at localhost:3000
npm run build    # Production build
npm run start    # Serve the production build
```

No test runner or linter is configured.

## Architecture

**Next.js 15 Pages Router**, plain JavaScript, Tailwind CSS 3. One page (`pages/index.js`) renders every section in order with `id` anchors: `#home` (hero), `#journey` (the 3D scroll tour), `#work` (wraps `#echosafe` and `#projects`), `#experience`, `#skills`, `#about`, `#personal`, `#contact`. Project cards have their own anchors (`#p-<id>`), used by the skills explorer. The site is being rebuilt in stages as "The Night Ride Lab" (brief in PR #7); `pages/moodboard.js` is an internal noindex page that must be deleted before merging to `main`.

Runtime dependencies: `next`, `react`, `react-dom`, `@vercel/speed-insights`, `three`, `@react-three/fiber`, `@react-three/drei`, `gsap` (all approved by Aadvik; pinned; three/R3F/GSAP load only on demand, never in first-load JS). Everything else is CSS or plain canvas/SVG. Ask before adding any other package.

**Design system** (`tailwind.config.js`, `styles/globals.css`):
- Colors (Night Ride Lab): `madrid` #F7F5EF page, `shack` #111114, `navy` #0B1026, `gold` #C6A15B (trim only, sparingly), `flood` #FFF3D6, `volt` #2F6BFF (Signal Blue, the only shouting colour; trails, scope trace, focus), `coral` #E8836B (cafe and sunset only), `bench` #1E5B4A. Text-safe shades: `volt-ink` #1D5EFF on light, `volt-lit` #4178FF on dark, `gold-ink` #88692F on light. Max two accents per screen; no purple gradients, tech-blue blobs or neon. The old tokens (`paper`, `ink`, `night`, `signal`, `cobalt`, `lime`...) are re-pointed at this palette until each section is rebuilt. `components/night/palette.js` has the WCAG `contrast()` helper.
- Fonts via `next/font/google` in `pages/_app.js`: Instrument Serif (`font-display`, one weight; `.font-display` forces 400, never fake bold), Source Sans 3 (`font-sans`), Geist Mono (`font-mono`).
- Shared classes: `.wrap` (page container), `.kicker`, `.btn` + `.btn-solid` / `.btn-outline`, `.chip`, `.link-draw`, `.enter` (hero entrance, stagger with `--d`).
- Every animation must respect `prefers-reduced-motion` (handled globally in `globals.css`).

**Components** (`components/`):
- `Navigation`: fixed pill nav (Aadvik Mishra, Work, Experience, About, Personal, Contact, Plain view toggle, Resume), IntersectionObserver active state, full-screen mobile menu.
- Plain view (`lib/usePlainView.js`): removes the 3D stage; remembered in localStorage and applied as `html.plain` before first paint by `pages/_document.js`.
- `night/Journey.js`: the hero (name `h1`, one line, View projects + Resume) and the sticky rounded stage. GSAP ScrollTrigger maps scroll to a stop index; HTML stop cards and a road-line progress bar (buttons) follow it even without WebGL. Stops live in `lib/stops.js` (copy + camera poses).
- `night/StageCanvas.js` (dynamic, never SSR): R3F canvas, on-demand frames, camera rig with heavy easing, dwell at each stop, lift between stops, view offset so the subject clears the card, subtle mouse parallax. Reduced motion snaps to stops. Quality scaling: drei `PerformanceMonitor` drops the pixel ratio to 1 on slow GPUs. The loader in `Journey.js` is an honest speedometer: the needle only moves on real events (3D code requested, code arrived, first frame drawn).
- `night/World.js` (`Scene`, place labels), `night/places.js` (Workshop, EchoSafeExploded, Tunnel, Floodlight, Garage, Cafe, PitStops, scenery), `night/kit.js` (shared materials, glow sprites, canvas textures, `makeBike()` stylised retro bike with no badges).
- Ride mode (`night/Ride.js` + `RideHUD`/`Joystick` in `Journey.js`): optional, from "Or ride the site" in the hero or "Ride the site" on the stage. The stage goes full screen, the bike leaves the garage and rides the loop on rails (W/S or arrows throttle and brake with heavy easing, A/D lane, joystick on touch). Near a stop a prompt offers Enter: pit signs open their case study, other stops exit to their section. Esc or "Exit ride" returns to the same scroll position. Stops by the road are `RIDE_POINTS` in `Ride.js`.
- Camera legs can pass through a waypoint (`cam.via` in `lib/stops.js`): the tunnel stop flies down the road and in through the north mouth, ending inside looking out.
- `CaseStudy` (content in `lib/caseStudies.js`): case-study dialog for the hardware, VLSI and ML projects (problem, my part, decisions, result). Opens with a circle wipe from the click via `openCase(id, x, y)` (project cards, the pits stop card, the 3D pit-stop signs), has its own URL `#case-<id>`, traps focus, Esc closes and focus returns. `[CONFIRM: ...]` text renders as a dashed gold tag. Web apps keep short cards.
- `EchoSafeExploded` (in `places.js`): frame, 4 mics, PCB, battery, 4 haptic motors with Signal Blue leader labels; opens as the camera arrives at the EchoSafe stop (`fx.explode` set by the camera rig). Frame shape is a placeholder until Aadvik confirms it.
- `PersonalSection` (data in `lib/personal.js`): personal pit lane; the poetry couplet is a marked placeholder until Aadvik picks one.
- `EchoSafeSection` + `EchoSafeDemo`: the featured capstone. The demo is an interactive illustration (pick a sound, click around the head, mics light up in arrival order, nearest motor buzzes; optional Web Audio synth).
- `ProjectsSection` + `ProjectVisuals`: filterable card grid. `ProjectVisuals` draws a visual for every card (`route`, `spectrum`, `mesh`, `layout`, `thermo`, `eeg`, `digit`, `bias`, `walk`, `hand`, `ecg`, `mood`, `pins`, `queue`, `code`, `food`). Keep them deterministic (no `Math.random`).
- `Cursor`: replaces the system cursor with one circle (never both) on fine pointers; grows over interactive elements, light outline inside `.on-dark` sections, and a thin Signal Blue trail that fades in about 0.5 s (one canvas, drawn only while it has something to fade). Off under reduced motion.
- `AboutSection` (intro, facts, stats strip; Stage 4 moves it into the tunnel), `ExperienceSection`, `SkillsSection` (skill explorer: click a skill to see where it was used), `ContactSection` (email shown once). The footer lives in `pages/index.js`.

**SEO/GEO**: meta, Open Graph/Twitter tags and schema.org JSON-LD (`STRUCTURED_DATA`: Person, WebSite, featured projects) live in `pages/index.js`. `public/robots.txt`, `public/sitemap.xml` (bump `lastmod` on real content changes), `public/llms.txt` (plain-language summary for AI tools; keep it in sync with site content) and `public/og.png` (1200×630 link preview).

`next.config.js` exposes `NEXT_PUBLIC_ON_VERCEL` so Speed Insights only loads on Vercel builds.

## Content Updates

- **Case studies**: `CASE_STUDIES` / `CASE_ORDER` / `PIT_IDS` in `lib/caseStudies.js`.
- **Projects**: edit the `projects` array in `lib/projects.js`. Fields: `id`, `title`, `meta`, `category` (`hardware`|`vlsi`|`ml`|`software`), `visual` (a key of `VISUALS` in `components/ProjectVisuals.js`), `blurb`, `tags`, `links`, optional `award`, `contain`.
- **Skills**: edit `skillGroups` in `lib/skills.js`. `used` lists project ids or `role:*` keys as evidence.
- **EchoSafe**: `FACTS`, `PIPELINE`, `TIMELINE` at the top of `components/EchoSafeSection.js`.
- **Experience**: `experiences` array in `lib/experience.js` (feeds the Experience section).
- **Resume**: replace `public/AadvikMishra_Resume.pdf`. **Profile image**: `public/Aadvik.jpeg`.

## Content rules

- Every claim must be real. Never invent projects, metrics, employers or skills.
- Aadvik graduated in May 2026; never call him a student.
- Do not claim Docker, Linux, TCL, Perl, Verilog or Assembly expertise.
- EchoSafe is a group senior design capstone, never a solo project. Do not call Aadvik team lead. His parts: the on-device sound classifier, the KiCad PCB designs and firmware; he is the only member still developing it. It is ear-worn, not a wrist device. Never claim testing on deaf or hard-of-hearing people or any safety certification.
- EchoSafe numbers: CNN classifier 97.6% on 1,059 labelled audio windows, about 3 ms forward pass on an ESP32-S3. Keep them consistent across `lib/stops.js`, `AboutSection.js`, `EchoSafeSection.js`, `pages/index.js` and `public/llms.txt`.
- Cadence Virtuoso layout is coursework/lab experience only. Security+ only as in progress, if at all. No GPA, visa/OPT status or phone number on the site. Call the internship company "WealthTech".
- Real Madrid and Royal Enfield may be named only in About/Personal copy; no logos, crests, badges, player likenesses or official imagery anywhere (favicon and OG image included). The bike is a stylised retro motorcycle, never an exact replica.
- Unverified numbers go in as `[CONFIRM: ...]` placeholders and must be listed for Aadvik.
- No em dashes in site text.
