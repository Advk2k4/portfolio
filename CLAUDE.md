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
- `Hero`: name, one-line intro, CTAs, link pills, and a stage that shows the 3D board. Until the 3D is ready, and permanently under reduced motion or without WebGL, it shows the 2D photo sticker and `SignalCanvas` traces instead.
- `BoardScene` (plain three.js, dynamically imported, never SSR): the hero diorama. A toy circuit board whose parts are projects (`PROJECTS` at the top) with the photo as a standee; drag to turn, hover lifts a part with a label, click jumps to its anchor. Models are built from primitives; traces and silkscreen are one canvas texture.
- `PlayMode` + `world/` (the "Aadvik's workbench" game, opened by the hero's Play button or W/A/S/D/↑ at the top of the page): full-screen overlay portalled into `#app-root` (keeps the fonts, sits above the nav).
  - `world/data.js`: zone layout and copy (`ZONES`, `ROADS`, `HALF`), shared with the minimap. Zone copy must stay factual.
  - `world/createWorld.js`: three.js + cannon-es. A raycast-vehicle car (arrows/WASD, Shift boost, Space jump, H horn, R reset), toon shading, particles, skid marks, camera shake, and one playable area per zone: EchoSafe (honk, mic towers light in arrival order, nearest motor buzzes), MicroVibe (fan wind), TinyTemp (OLED shows your speed), NoC (light 9 router pads), capacitor bowling, jump ramps, contact signs, about standee. The ground is a big static box, not a `CANNON.Plane`: cannon-es 0.20 raycasts miss a rotated plane on half the map. `?debug` exposes `window.__world` (teleport) for browser tests.
  - `world/audio.js`: every sound is synthesized with Web Audio (no audio files).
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
- **Experience**: `experiences` array in `components/ExperienceSection.js`.
- **Resume**: replace `public/AadvikMishra_Resume.pdf`. **Profile image**: `public/Aadvik.jpeg`.

## Content rules

- Every claim must be real. Never invent projects, metrics, employers or skills.
- Aadvik graduated in May 2026; never call him a student.
- Do not claim Docker, Linux, TCL, Perl, Verilog or Assembly.
- EchoSafe is a group senior design capstone (Aadvik: team lead, ML pipeline, all software-hardware integration). It is ear-worn, not a wrist device.
- EchoSafe accuracy on the site is 91% (Aadvik's call). Keep it consistent in `AboutSection.js` and `EchoSafeSection.js`.
- No em dashes in site text.
