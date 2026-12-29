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

**Next.js 15 Pages Router**, plain JavaScript, Tailwind CSS 3. One page (`pages/index.js`) renders every section in order with `id` anchors, in this order: `#home`, `#about`, `#echosafe`, `#projects`, `#experience`, `#skills`, `#contact`. Sections meet with sharp colour cuts (Aadvik tried gradient blends and prefers the hard edges). Project cards have their own anchors (`#p-<id>`), used by the skills explorer.

Runtime dependencies: `next`, `react`, `react-dom`, `@vercel/speed-insights`, `three` and `cannon-es` (both approved by Aadvik for the 3D hero and the drivable world; pinned, loaded only on demand). Everything else is CSS or plain canvas/SVG. Ask before adding any other package.

**Design system** (`tailwind.config.js`, `styles/globals.css`):
- Colors: `paper` (cream base), `ink`, `muted`, `night` (dark band), `signal` (orange), `cobalt`, `lime`. No violet.
- Fonts via `next/font/google` in `pages/_app.js`: Bricolage Grotesque (`font-display`), Geist (`font-sans`), Geist Mono (`font-mono`).
- Shared classes: `.wrap` (page container), `.kicker`, `.btn` + `.btn-solid` / `.btn-outline`, `.chip`, `.link-draw`, `.enter` (hero entrance, stagger with `--d`).
- Every animation must respect `prefers-reduced-motion` (handled globally in `globals.css`).

**Components** (`components/`):
- `Navigation`: fixed pill nav, IntersectionObserver active state, full-screen mobile menu.
- `HeroWorld`: the homepage hero IS a game, "Aadvik's Ride": a small toon-shaded island you ride a motorcycle around. Before riding, a compact title card (name as the `h1`, one line, Ride + Skip to portfolio, links) sits bottom-left over the island. Desktop: Ride or W/A/D/arrows (hero in view) rides in place, Esc stops, scrolling away stops; the nav hides while riding (`html[data-riding]`, CSS in `globals.css`). Touch: Ride goes full screen with a joystick plus BOOST/JUMP/HORN. Riding HUD stays minimal: "explored x/N", mute, Stop, a fading key hint, a speed pill, toasts, and a side panel (top sheet on phones) with the real content of the stop you're at plus a button into the page. Reduced motion or no WebGL shows `Hero` instead.
- `Hero`: the plain 2D hero (name, intro, CTAs, link pills, photo sticker, `SignalCanvas` traces). Used only as the fallback for `HeroWorld`.
- `world/` (dynamically imported, never SSR):
  - `world/data.js`: the island layout and every stop's copy: `PLACES` (start, EchoSafe Lab, projects, experience, skills, pitch, hill, contact), `PADS` (8 project pads from `lib/projects.js`), `MILESTONES` (a lamp post per role from `lib/experience.js`), skills from `lib/skills.js`, `PATHS`, `CRATES`, `RAMPS`, `PITCH`, `HILL`. Copy must stay factual.
  - `world/createWorld.js`: three.js + cannon-es. MeshToonMaterial everywhere (3-band gradient), golden-hour sky, sea with foam ring, instanced trees/bushes/flowers. Place names are constant-size sprites (`sizeAttenuation: false`) that fade by distance; the name is painted on the hub plaza. The bike is an arcade controller on the analytic terrain height `H(x, z)` stepped at 120 Hz (lean, wheelie on boost, jumps, ramp/crest launches, landings), circle/box colliders, a chase camera that swings behind it. cannon-es only runs props (football + goals → cheer/confetti/toast; skill crates) via a kinematic sphere at the bike; the ground is a big static box, not a `CANNON.Plane` (cannon-es 0.20 raycasts miss rotated planes). EchoSafe Lab: a bust wearing the device, honk (H) and four mic towers light in arrival order, the nearest motor buzzes. `?debug` exposes `window.__world` (`teleport(x, z, heading)`) for browser tests.
  - `world/bike.js`: the motorcycle and rider built from primitives (a black single-cylinder classic; no brand logos).
  - `world/audio.js`: every sound is synthesized with Web Audio (no audio files): thumping single-cylinder engine, horn, crowd cheer, landings.
  - No club crests or brand logos anywhere in the world: words and colours only.
- `EchoSafeSection` + `EchoSafeDemo`: the featured capstone. The demo is an interactive illustration (pick a sound, click around the head, mics light up in arrival order, nearest motor buzzes; optional Web Audio synth).
- `ProjectsSection` + `ProjectVisuals`: filterable card grid. `ProjectVisuals` draws a visual for every card (`route`, `spectrum`, `mesh`, `layout`, `thermo`, `eeg`, `digit`, `bias`, `walk`, `hand`, `ecg`, `mood`, `pins`, `queue`, `code`, `food`). Keep them deterministic (no `Math.random`).
- `Cursor`: replaces the system cursor with one circle (never both) on fine pointers; grows over interactive elements, light outline inside `.on-dark` sections. Off under reduced motion.
- `AboutSection` (intro, facts, stats strip; sits right after the hero), `ExperienceSection`, `SkillsSection` (skill explorer: click a skill to see where it was used), `ContactSection` (email shown once). The footer lives in `pages/index.js`.

**SEO/GEO**: meta, Open Graph/Twitter tags and schema.org JSON-LD (`STRUCTURED_DATA`: Person, WebSite, featured projects) live in `pages/index.js`. `public/robots.txt`, `public/sitemap.xml` (bump `lastmod` on real content changes), `public/llms.txt` (plain-language summary for AI tools; keep it in sync with site content) and `public/og.png` (1200×630 link preview).

`next.config.js` exposes `NEXT_PUBLIC_ON_VERCEL` so Speed Insights only loads on Vercel builds.

## Content Updates

- **Projects**: edit the `projects` array in `lib/projects.js`. Fields: `id`, `title`, `meta`, `category` (`hardware`|`vlsi`|`ml`|`software`), `visual` (a key of `VISUALS` in `components/ProjectVisuals.js`), `blurb`, `tags`, `links`, optional `award`, `contain`.
- **Skills**: edit `skillGroups` in `lib/skills.js`. `used` lists project ids or `role:*` keys as evidence.
- **EchoSafe**: `FACTS`, `PIPELINE`, `TIMELINE` at the top of `components/EchoSafeSection.js`.
- **Experience**: `experiences` array in `lib/experience.js` (feeds the Experience section and the world's arches).
- **Resume**: replace `public/AadvikMishra_Resume.pdf`. **Profile image**: `public/Aadvik.jpeg`.

## Content rules

- Every claim must be real. Never invent projects, metrics, employers or skills.
- Aadvik graduated in May 2026; never call him a student.
- Do not claim Docker, Linux, TCL, Perl, Verilog or Assembly.
- EchoSafe is a group senior design capstone (Aadvik: team lead, ML pipeline, all software-hardware integration). It is ear-worn, not a wrist device.
- EchoSafe accuracy on the site is 91% (Aadvik's call). Keep it consistent in `AboutSection.js` and `EchoSafeSection.js`.
- No em dashes in site text.
