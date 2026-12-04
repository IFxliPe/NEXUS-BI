# Landing redesign: "Sky + Layers" — design

Status: approved by the user on 2026-12-04.
Approved mockup: `.superpowers/brainstorm/3546-1796388114/content/combined-v5.html` (copied to
`docs/design/landing-sky-layers-mockup.html` by the implementation plan).

## 1. Intent

NEXUS BI analyses business data (CSV) with Python-computed metrics and an AI that explains them.
The user wants a landing page that looks spectacular and professional, unlike common templates.
It must be scroll-driven and react to the mouse, support light and dark themes, offer four
languages and feel very fast.

The old hero (Intelligence Sphere) is dropped at the user's request.

## 2. Goals, non-goals, anti-goals

Goals:
- Replace the home page (`/`) with the approved four-act scroll story.
- Light and dark themes that both look intentional, with a toggle and no flash on load.
- Four languages on the landing and the shared header: Spanish, English, French, German.
- Fast: small first load, smooth scroll, no work when nothing moves.

Non-goals (later milestones):
- Sign-in, 2FA, cookie banner, privacy and terms pages (M8 and a legal milestone).
- Translating the `/upload` and dashboard copy (the language infrastructure is built here, the strings come later).
- Locale-prefixed routes and per-locale SEO.

Anti-goals (a failure even if it works):
- Any leftover fragment of the NEXUS mask during the fly-through, on any screen size.
- Text that is hard to read in either theme.
- Figures presented as real when they are not. Example numbers are labelled as synthetic.
- Jank: dropped frames while scrolling on a mid-range laptop.

## 3. Approaches considered

1. Round 1: canvas-drawn concepts (data valley, cinematic city, glass prism). Rejected: looked drawn, not premium.
2. Round 2: photo-based concepts (aurora, iridescent silk, flight through text over clouds). Rejected,
   except the clouds concept, which the user found professional.
3. Round 3: built on motionsites.ai free prompts: "Layers" (Strata AI style, glass data slabs video),
   "Horizon" (AI Runtime style), refined "Sky".
4. Chosen: "Sky" combined with the "Layers" video. The user picked it and iterated on it (v4, v5).

## 4. The design (what the user approved)

One page with a pinned stage. Scroll progress p (0 to 1) drives four acts:

| Act | p | What happens |
|-----|---|--------------|
| 1 NEXUS | 0 – 0.22 | Giant "NEXUS" cut out of a page-coloured cover shows clouds inside the letters. Scroll zooms into the crossing of the X until the clouds fill the screen. |
| 2 Sky | 0.18 – 0.54 | "Ask your data." headline, a glass AI prompt box that types an example question, then a glass answer card with a mini bar chart. |
| 3 Layers | 0.48 – 0.88 | The answer card sinks into the clouds; a veil fades to the page colour; the glass data slabs video appears with the three real product steps (upload, validate, read) highlighted in turn, and two glass cards (Validation, Metrics). |
| 4 Start | 0.84 – 1 | The slabs move up and shrink; "Start with one file." with the primary actions and figures. |

Shared header: wordmark, glass nav pill, language menu (globe icon), theme toggle (sun/moon), "Sign in".
Its colours follow what is behind it (page or photo). Right edge: four progress dots, one per act.

Visual system (one system for every act):
- Type: Inter Tight for everything; Big Shoulders Display 900 only for the word NEXUS (subset to those letters).
- Palette: violet `#4d19b1 → #6f5adc` (primary actions, logo, step numbers, progress), teal `#9ff0ec` / `#16968c` light (kickers, caret, highlights).
- Dark page `#0d0c11`, light page `#f3f2f8`. Faint square grid behind the Layers act.
- One glass recipe (fill, hairline, inner highlight, blur 16px) used by nav, prompt box, answer card and cards.
- Dark clouds get a violet tint to match the slabs. In light theme the slabs video is colour-inverted (black backdrop becomes white, hues kept), so there is no dark box.
- Native cursor. Every control has a visible hover and press state, and a keyboard focus ring.

Interaction:
- Mouse: photo and slabs parallax; glass cards tilt toward the cursor.
- Theme switch: one cross-fade of the whole page (View Transitions API; instant fallback).
- Language menu: four options, closes on outside click and Escape.

## 5. How it is built (decided calls)

- Next.js 16 App Router (read `frontend/AGENTS.md` first). The home page is a client component tree under
  `src/components/landing/`. No chart or animation library.
- Scroll engine: one `requestAnimationFrame` loop that renders only when scroll, pointer or theme changed.
  It writes transforms and opacity only (compositor-friendly). GSAP and Lenis are not used: they are not
  needed for this effect and would add weight. (Both were approved earlier; this is a deliberate change.)
- NEXUS mask: drawn on a `<canvas>` (SVG text breaks at very large zoom because browsers cap font size).
  The zoom origin is the deepest point inside the X, found with a distance transform of the rendered glyph,
  recomputed on resize and after the font loads. The cover fades only once the X covers the screen.
- Theme: `data-theme` on `<html>`, saved in `localStorage`, default from `prefers-color-scheme`, set by a
  tiny inline script before paint to avoid a flash.
- i18n: typed dictionaries `es`, `en`, `fr`, `de` in `src/lib/i18n/`, a React context, choice saved in
  `localStorage`, default from `navigator.language`, `<html lang>` updated. French uses narrow no-break
  spaces before `? ! :` and `%`.
- Assets: the two cloud photos (Unsplash licence, free for commercial use) are downloaded and served from
  `public/landing/` as AVIF/WebP at 1280 and 1920 widths; the light photo loads lazily. The video loads only
  when the user nears act 3 and pauses when off screen; a WebP poster shows first.
- Reduced motion: no zoom or parallax; each act is shown as a static section in normal page flow.
- Mobile: same acts, smaller type, cards hidden, nav pill hidden.
- Figures: the answer card and the final stats use example values labelled "synthetic example". Product
  claims must be true: "metrics computed in Python" and "AI never invents figures" are true; timing or
  rule-count claims are shown only if measured from the real backend (otherwise removed).
- The old landing (Hero, Capabilities, PlannedCards, ScrollMotion) and the sphere code
  (`src/components/visualization/`, `/lab/sphere-benchmark`) are deleted; git history keeps them.
- `/upload` keeps working and uses the new header and theme tokens.

## 6. Decided: the slabs video

- The slabs video and its poster come from a motionsites.ai free prompt and are hosted on their CDN.
  We do not own them. Decision (user, 2026-12-04): use them for now, during development only, and
  replace them with our own video before production (M10). The URLs live in one constant marked
  dev-only so the swap is a one-line change.

## 7. Verification

- `npm.cmd run lint` and `tsc` clean.
- Browser check with screenshots at 390×844, 1440×860 and 1887×912, both themes, all four languages,
  every act boundary; no mask fragments.
- Performance: Lighthouse on the production build (target: LCP under 2.5 s, CLS under 0.1, no long tasks
  while scrolling).
