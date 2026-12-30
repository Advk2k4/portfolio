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

**Next.js 15 Pages Router**, plain JavaScript, Tailwind CSS 3. One page (`pages/index.js`) renders every section in order with `id` anchors: `#home` (hero), `#about`, `#work` (wraps `#echosafe` and `#projects`), `#experience`, `#skills`, `#contact`. Project cards have their own anchors (`#p-<id>`), used by the skills explorer. Redesign history: PR #7.

Runtime dependencies: `next`, `react`, `react-dom`, `@vercel/speed-insights`, `three`, `@react-three/fiber`, `@react-three/drei` (all approved by Aadvik; pinned; three/R3F load only on demand, never in first-load JS). Everything else is CSS or plain canvas/SVG. Ask before adding any other package.

**Design system** (`tailwind.config.js`, `styles/globals.css`):
- Colors (Night Ride Lab): `madrid` #F7F5EF page, `shack` #111114, `navy` #0B1026, `gold` #C6A15B (trim only, sparingly), `flood` #FFF3D6, `volt` #2F6BFF (Signal Blue, the only shouting colour; trails, scope trace, focus), `coral` #E8836B (cafe and sunset only), `bench` #1E5B4A. Text-safe shades: `volt-ink` #1D5EFF on light, `volt-lit` #4178FF on dark, `gold-ink` #88692F on light. Max two accents per screen; no purple gradients, tech-blue blobs or neon. The old tokens (`paper`, `ink`, `night`, `signal`, `cobalt`, `lime`...) are re-pointed at this palette until each section is rebuilt. `lib/palette.js` has the WCAG `contrast()` helper.
- Fonts via `next/font/google` in `pages/_app.js`: Instrument Serif (`font-display`, one weight; `.font-display` forces 400, never fake bold), Source Sans 3 (`font-sans`), Geist Mono (`font-mono`).
- Shared classes: `.wrap` (page container), `.kicker`, `.btn` + `.btn-solid` / `.btn-outline`, `.chip`, `.link-draw`, `.enter` (hero entrance, stagger with `--d`).
- Every animation must respect `prefers-reduced-motion` (handled globally in `globals.css`).

**Components** (`components/`):
- `Navigation`: fixed pill nav (Aadvik Mishra, About, Work, Experience, Contact, Plain view toggle, Resume), IntersectionObserver active state, full-screen mobile menu.
- Plain view (`lib/usePlainView.js`): removes the hero stage; remembered in localStorage and applied as `html.plain` before first paint by `pages/_document.js`. Everything in the stage must therefore also exist on the page.
- `Hero`: type first, then the stage: **Aadvik's bike garage is the menu**. Poster first (`assets/hero-wide.jpg`, `hero-tall.jpg`); on desktop the live scene loads after the page is idle and fades in; phones, reduced motion and save-data load it from "Step into the garage". A button row under the stage opens the same cards without 3D. The stage also holds which milestone and which drawer is showing.
- `hero/stops.js`: what each thing means and where the camera goes. Headlamp, sign or the body of the bike = About, engine = EchoSafe, workbench = Work (six job sheets pinned above it, each opens its case study), rear-view mirror = Experience (what is behind you: a road with one milestone per role), tool chest = Toolbox (one drawer per skill group slides out), shop phone = Contact.
- `hero/BikeScene.js` (R3F scene: bike, lights, camera; drag to orbit within limits, click a thing or its dot and the camera goes to it; a drag never picks, a click never turns, page scroll is never captured), `hero/Garage.js` (the room, drawers and job sheets), `hero/Mirror.js` (the road, a small scene drawn onto the mirror's glass only while Experience is open; stones come from `lib/experience.js`), `hero/kit.js` (shared helpers), `hero/StopPanel.js` (the cards; summaries only, from the same `lib/` data).
- The room's light is baked: `public/hero/garage.glb` is geometry only and `garage-{floor,walls,props}.webp` are shown as they are, so no live light touches the room. The lights in `BikeScene.js` are for the bike alone. `garage-env.webp` is what the bike's paint and chrome reflect.
- `tools/blender/` (not part of the build; needs Python with `bpy`, and `pyoidn` for the bake): `bike.py` is the model, built from outlines traced off the side reference photo in photo pixels (`P(px, py)`; 550 px = 1 m), so fix a shape by fixing its outline. `garage.py` is the room; its positions (sheets, chest, drawers, phone) are repeated in `Garage.js` and `stops.js`. `render.py side` renders the bike in the photo's framing for comparison, `front|rear|left|bench|chest|door|phone` are checks, `wide|tall` make the posters (keep `VIEWS` in step with `HOME` in `BikeScene.js`), `pano` makes the reflections, `bake` makes the room's pictures and mesh (`bake.py`), `export.py` makes the bike's GLB. Both GLBs then go through `npx @gltf-transform/cli meshopt in.glb out.glb`. Mesh names are `<part>__<material>` on the bike and `<part>__<picture>` in the room. The tank pattern, lettering and job sheets are drawn by `art/make.py` (Pillow; Yellowtail font, Apache 2.0); redo the sheets if `CASE_ORDER` or a title changes.
- `CaseStudy` (content in `lib/caseStudies.js`): case-study dialog for the hardware, VLSI and ML projects. Opens with a circle wipe via `openCase(id, x, y)`, has its own URL `#case-<id>`, traps focus, Esc closes and focus returns. Web apps keep short cards.
- `EchoSafeSection` + `EchoSafeDemo`: the featured capstone. The demo is an interactive illustration (pick a sound, click around the head, mics light up in arrival order, nearest motor buzzes; optional Web Audio synth).
- `ProjectsSection` + `ProjectVisuals`: card grid with two scopes (Selected work = projects with a case study; Full archive = all) and category filters. `ProjectVisuals` draws a visual for every card (`route`, `spectrum`, `mesh`, `layout`, `thermo`, `eeg`, `digit`, `bias`, `walk`, `hand`, `ecg`, `mood`, `pins`, `queue`, `code`, `food`). Keep them deterministic (no `Math.random`).
- `Cursor`: replaces the system cursor with one circle (never both) on fine pointers; grows over interactive elements, light outline inside `.on-dark` sections, and a thin Signal Blue trail that fades in about 0.5 s (one canvas, drawn only while it has something to fade). Off under reduced motion.
- `AboutSection` (intro, portrait, facts, stats strip), `ExperienceSection`, `SkillsSection` (skill explorer: click a skill to see where it was used; `course: true` in `lib/skills.js` marks coursework-only tools), `ContactSection` (email shown once). The footer lives in `pages/index.js`.

**SEO/GEO**: meta, Open Graph/Twitter tags and schema.org JSON-LD (`STRUCTURED_DATA`: Person, WebSite, featured projects) live in `pages/index.js`. `public/robots.txt`, `public/sitemap.xml` (bump `lastmod` on real content changes), `public/llms.txt` (plain-language summary for AI tools; keep it in sync with site content) and `public/og.png` (1200×630 link preview).

`next.config.js` exposes `NEXT_PUBLIC_ON_VERCEL` so Speed Insights only loads on Vercel builds.

## Content Updates

- **Case studies**: `CASE_STUDIES` / `CASE_ORDER` in `lib/caseStudies.js`.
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
- EchoSafe numbers: CNN classifier 97.6% on 1,059 labelled audio windows, about 3 ms forward pass on an ESP32-S3. Keep them consistent across `components/hero/StopPanel.js`, `AboutSection.js`, `EchoSafeSection.js`, `pages/index.js` and `public/llms.txt`.
- Cadence Virtuoso layout is coursework/lab experience only. Security+ only as in progress, if at all. No GPA, visa/OPT status or phone number on the site. Call the internship company "WealthTech".
- Real Madrid and Royal Enfield may be named only in the About copy; no logos, crests, badges, player likenesses or official imagery anywhere (favicon and OG image included), with one exception Aadvik asked for: the hero bike model carries its own tank badge, "Goan Classic 350" side-panel lettering and tank pattern, as on Aadvik's motorcycle. Keep them on the bike; never use them as site branding.
- Never publish an unverified number or a visible placeholder; ask Aadvik instead.
- No em dashes in site text.
