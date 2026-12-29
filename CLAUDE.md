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

Runtime dependencies: `next`, `react`, `react-dom`, `@vercel/speed-insights`, `three` (approved by Aadvik for the 3D hero; pinned, loaded only on demand). Everything else is CSS or plain canvas/SVG. Ask before adding any other package.

**Design system** (`tailwind.config.js`, `styles/globals.css`):
- Colors: `paper` (cream base), `ink`, `muted`, `night` (dark band), `signal` (orange), `cobalt`, `lime`. No violet.
- Fonts via `next/font/google` in `pages/_app.js`: Bricolage Grotesque (`font-display`), Geist (`font-sans`), Geist Mono (`font-mono`).
- Shared classes: `.wrap` (page container), `.kicker`, `.btn` + `.btn-solid` / `.btn-outline`, `.chip`, `.link-draw`, `.enter` (hero entrance, stagger with `--d`).
- Every animation must respect `prefers-reduced-motion` (handled globally in `globals.css`).

**Components** (`components/`):
- `Navigation`: fixed pill nav, IntersectionObserver active state, full-screen mobile menu.
- `HeroMatrix`: the homepage hero. A dark rounded card with the name in huge type (the `h1`), the one-liner, CTAs and links, over a live 3D LED wall. The wall cycles through pictures (HI!, chip, EchoSafe waveform, network-on-chip, `</>`, motorcycle), each with a caption card that links into the page (`FRAMES` at the top of the file; keep the copy factual). Cursor pushes light through the blocks, drag tilts the wall, click sends a shockwave and skips ahead; scrolling away scatters the blocks. Reduced motion: one still picture, arrows still work. No WebGL: a flat CSS dot grid (`.led-dots`) and no caption.
- `led/createMatrix.js` (dynamically imported, never SSR): three.js. One `InstancedBufferGeometry` of rounded boxes (one per cell, overscanned 1.3x so tilting never shows an edge) and a custom `ShaderMaterial`; each picture is drawn on a small canvas (one pixel per cell) and read by the vertex shader as a texture, with a sweeping wipe between pictures. Soft `UnrealBloomPass` glow. Pauses when off screen or the tab is hidden.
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
- **Experience**: `experiences` array in `lib/experience.js` (feeds the Experience section).
- **Resume**: replace `public/AadvikMishra_Resume.pdf`. **Profile image**: `public/Aadvik.jpeg`.

## Content rules

- Every claim must be real. Never invent projects, metrics, employers or skills.
- Aadvik graduated in May 2026; never call him a student.
- Do not claim Docker, Linux, TCL, Perl, Verilog or Assembly.
- EchoSafe is a group senior design capstone (Aadvik: team lead, ML pipeline, all software-hardware integration). It is ear-worn, not a wrist device.
- EchoSafe accuracy on the site is 91% (Aadvik's call). Keep it consistent in `AboutSection.js` and `EchoSafeSection.js`.
- No em dashes in site text.
