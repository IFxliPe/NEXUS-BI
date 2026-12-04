# Landing "Sky + Layers" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the home page with the approved four-act scroll story, plus app-wide light/dark themes and a four-language header.

**Architecture:** A fixed full-screen stage inside a 540vh page. One `requestAnimationFrame` loop reads scroll progress `p` and the smoothed pointer, calls a pure `computeFrame()` and writes only transforms and opacity. The NEXUS cut-out is a canvas; its zoom origin comes from a pure distance-transform function. Theme and locale are resolved before paint by an inline script and read in React with `useSyncExternalStore`.

**Tech Stack:** Next.js 16.4.6 App Router, React 19.3, Tailwind 4.3, TypeScript, `next/font/google`, `next/image`, Vitest (new, unit tests for pure modules only).

**Spec:** `docs/superpowers/specs/2026-12-04-landing-sky-layers-design.md`
**Visual and timing reference:** the approved mockup `.superpowers/brainstorm/3546-1796388114/content/combined-v5.html`. Task 1 copies it to `docs/design/landing-sky-layers-mockup.html`. Every CSS value, timing range and copy string not pinned here is ported from that file (CSS lines 1-148, markup 150-200, dictionary 218-241, frame logic 276-378).

## Global Constraints

- Read `frontend/AGENTS.md` and the relevant guide in `frontend/node_modules/next/dist/docs/01-app/` before writing Next.js code (fonts, images, scripts in layout).
- Commands: `npm.cmd` from `frontend/`. Never push. Commit locally at task ends.
- No chart or animation library. GSAP and Lenis are not used.
- The loop writes `transform`, `opacity`, `visibility` and `pointer-events` only. It renders only when scroll, pointer, size or theme changed.
- Colours: violet `#4d19b1 → #6f5adc`; teal `#9ff0ec` (dark) / `#16968c` (light); page `#0d0c11` (dark) / `#f3f2f8` (light).
- Type: Inter Tight for everything; Big Shoulders Display 900 only for the word NEXUS.
- One glass recipe (fill, hairline, inner highlight, `backdrop-filter: blur(16px)`).
- Locales: `es`, `en`, `fr`, `de`. French uses U+202F (narrow no-break space) before `? ! :` and `%`.
- Example figures carry a visible "Synthetic example" label. No timing or rule-count claim anywhere.
- Slabs video and poster are third-party, dev-only: their URLs live only in `src/components/landing/assets.ts` with a comment `DEV ONLY: third-party (motionsites.ai). Replace before M10.`
- Breakpoint for the mobile layout: `max-width: 820px` (from the mockup).
- Every control: visible hover, press and `:focus-visible` states.

## Review Focus

1. Theme flash: a dark-preferring visitor with no stored choice must never see a light frame on first load (and the reverse). Pinned by the inline-script test in Task 2 and the browser check in Task 8.
2. Mask fragments on unusual viewports (very wide 2560×900, very tall 390×844, window resized mid-scroll, font loading late). Pinned by `zoomScaleNeeded` tests in Task 1 and the resize/viewport matrix in Task 8.
3. Unsupported or missing stored values (`localStorage` throws, `theme: "blue"`, `locale: "pt-BR"`). Must fall back silently. Pinned by `resolveTheme` / `resolveLocale` tests in Tasks 2 and 3.
4. A visitor who scrolls fast past act 3 before the video loads, or scrolls back to the top: video must pause when hidden and the typing demo must reset. Pinned by `computeFrame` tests (`videoShouldPlay`, `askVisible`) in Task 7.
5. Reduced motion: no zoom, no parallax, all content readable in normal flow, no empty 540vh page. Pinned by the reduced-motion browser check in Task 8 and the `data-static` CSS in Task 6.

---

### Task 1: Vitest and the pure motion and mask math

**Files:**
- Create: `frontend/vitest.config.ts`, `frontend/src/lib/motion.ts`, `frontend/src/components/landing/nexus-mask.ts`
- Test: `frontend/src/lib/motion.test.ts`, `frontend/src/components/landing/nexus-mask.test.ts`
- Modify: `frontend/package.json` (devDependency `vitest`, script `"test": "vitest run"`)
- Create: `docs/design/landing-sky-layers-mockup.html` (copy of the mockup)

**Interfaces:**
- Produces (`src/lib/motion.ts`): `clamp(v: number, min = 0, max = 1): number`, `range(p: number, a: number, b: number): number` (clamped 0..1), `easeOut(t: number): number` (cubic `1-(1-t)^3`), `easeInOut(t: number): number` (cubic), `lerp(a: number, b: number, t: number): number`.
- Produces (`nexus-mask.ts`):
  - `findZoomOrigin(rgba: Uint8ClampedArray, w: number, h: number): { x: number; y: number; depth: number }` — local coords of the filled pixel (alpha > 127) farthest from any empty pixel; `depth` in px. Algorithm: chamfer 3-4 distance transform, two passes, port of mockup lines 297-305 (`depth = best / 3`). Out-of-bounds counts as empty.
  - `zoomScaleNeeded(origin: { x: number; y: number }, depth: number, view: { w: number; h: number }): number` = `max(80, hypot(max(x, w-x), max(y, h-y)) / max(4, depth - 2) * 1.25)`.

- [ ] **Step 1: Install Vitest, add the script and config** (`environment: "node"`, include `src/**/*.test.ts`, alias `@` to `src`). Copy the mockup to `docs/design/`.
- [ ] **Step 2: Write the failing tests**

```ts
// motion.test.ts
expect(range(0.5, 0, 1)).toBe(0.5); expect(range(-1, 0, 1)).toBe(0); expect(range(2, 0, 1)).toBe(1);
expect(easeOut(0)).toBe(0); expect(easeOut(1)).toBe(1); expect(easeInOut(0.5)).toBeCloseTo(0.5);
expect(lerp(10, 20, 0.25)).toBe(12.5);

// nexus-mask.test.ts — helper rect(w, h, x0, y0, x1, y1) builds RGBA with alpha 255 inside
test("rectangle: origin at its centre, depth = half the short side", () => {
  const o = findZoomOrigin(rect(30, 20, 5, 5, 25, 15), 30, 20);
  expect(Math.abs(o.x - 15)).toBeLessThanOrEqual(1); expect(Math.abs(o.y - 10)).toBeLessThanOrEqual(1);
  expect(o.depth).toBeGreaterThanOrEqual(4); expect(o.depth).toBeLessThanOrEqual(6);
});
test("cross: origin at the crossing", () => { /* two 6px bars crossing at (20,20) in 40x40 */ expect(near(o, 20, 20, 2)).toBe(true); });
test("empty image: depth 0", () => { expect(findZoomOrigin(new Uint8ClampedArray(4*16), 4, 4).depth).toBe(0); });
test("zoomScaleNeeded has a floor of 80", () => { expect(zoomScaleNeeded({x:50,y:50}, 1000, {w:100,h:100})).toBe(80); });
test("zoomScaleNeeded covers the farthest corner", () => {
  expect(zoomScaleNeeded({x:100,y:100}, 12, {w:1000,h:500})).toBeCloseTo(Math.hypot(900,400)/10*1.25);
});
test("thin stroke uses depth floor 4", () => { expect(zoomScaleNeeded({x:0,y:0}, 2, {w:400,h:300})).toBeCloseTo(500/4*1.25); });
```

- [ ] **Step 3: Run** `npm.cmd test` — Expected: FAIL (modules not found).
- [ ] **Step 4: Implement both modules.**
- [ ] **Step 5: Run** `npm.cmd test` — Expected: all pass. Then `npx.cmd tsc --noEmit` and `npm.cmd run lint` clean.
- [ ] **Step 6: Commit** `test: add vitest and the landing motion and mask math`

### Task 2: Theme system (tokens, fonts, no-flash script, toggle)

**Files:**
- Create: `frontend/src/lib/theme.ts`, `frontend/src/lib/theme.test.ts`, `frontend/src/components/layout/ThemeToggle.tsx`
- Modify: `frontend/src/app/globals.css`, `frontend/src/app/layout.tsx`, every file under `src/components/upload`, `src/components/dashboard`, `src/app/upload` that uses colour classes

**Interfaces:**
- Produces (`theme.ts`): `type Theme = "light" | "dark"`; `THEME_STORAGE_KEY = "nexus-theme"`; `resolveTheme(stored: string | null, prefersDark: boolean): Theme`; `BOOT_SCRIPT: string` (sets `data-theme` and `lang` on `<html>` before paint; wraps `localStorage` in try/catch; the locale part uses the same rules as `resolveLocale` in Task 3, key `"nexus-locale"`); `useTheme(): [Theme, (t: Theme) => void]` via `useSyncExternalStore` on `document.documentElement` `data-theme` (MutationObserver), server snapshot `"dark"`; the setter writes storage (try/catch) and swaps the attribute inside `document.startViewTransition` when available.
- Produces (CSS): theme variables on `:root[data-theme=dark]` / `:root[data-theme=light]`: `--bg`, `--fg`, `--fg-soft`, `--fg-mute`, `--line`, `--surface`, `--grid`, `--accent` (teal), `--primary` `#4d19b1`, `--primary-2` `#6f5adc`, and the glass variables. Tailwind colour tokens map to them in `@theme inline`: `page → --bg`, `fg`, `fg-soft`, `fg-mute`, `line`, `surface`, `accent`, `primary`.
- Produces (fonts): `--font-sans` = Inter Tight (`next/font/google`, variable weight), `--font-nexus` = Big Shoulders Display weight 900, latin, `display: "block"`. `--font-display` points to Inter Tight. Anybody and Geist are removed.

- [ ] **Step 1: Write the failing tests**

```ts
expect(resolveTheme("light", true)).toBe("light");
expect(resolveTheme("dark", false)).toBe("dark");
expect(resolveTheme(null, true)).toBe("dark");
expect(resolveTheme("blue", false)).toBe("light");
test("BOOT_SCRIPT survives a throwing localStorage", () => {
  const html = { dataset: {} as Record<string,string>, lang: "" };
  const env = { document: { documentElement: html }, localStorage: { getItem() { throw new Error(); } },
    matchMedia: () => ({ matches: true }), navigator: { languages: ["fr-FR"] } };
  new Function(...Object.keys(env), BOOT_SCRIPT)(...Object.values(env));
  expect(html.dataset.theme).toBe("dark"); expect(html.lang).toBe("fr");
});
```

- [ ] **Step 2: Run** `npm.cmd test` — Expected: FAIL.
- [ ] **Step 3: Implement `theme.ts`.** Inject `BOOT_SCRIPT` as the first child of `<head>` in `layout.tsx` (follow the Next 16 docs for inline scripts in the root layout); add `suppressHydrationWarning` on `<html>`.
- [ ] **Step 4: Rewrite the tokens in `globals.css`.** Rename classes mechanically: `ink → page`, `bone → fg`, `bone-soft → fg-soft`, `bone-mute → fg-mute`, `ice → accent` (`surface`, `line` keep their names). Remove `paper*`, `sand`, `warm-grey`, `cobalt*`, `violet`, `gold` once Task 6 deletes their last users; until then leave them.
- [ ] **Step 5: Implement `ThemeToggle`**: icon button, sun icon in dark, moon in light (SVG paths from mockup lines 262-263), `aria-label` from the dictionary (Task 3 wires the text; use a prop `label: string` now).
- [ ] **Step 6: Verify.** `npm.cmd test`, `tsc`, lint clean. Browser: `/upload` with a validated sample and the dashboard readable in both themes at 1440; reload with each stored theme shows no flash.
- [ ] **Step 7: Commit** `feat: add light and dark themes with a no-flash boot script`

### Task 3: i18n (dictionaries, provider, language menu)

**Files:**
- Create: `frontend/src/lib/i18n/{index.ts,en.ts,es.ts,fr.ts,de.ts,LocaleProvider.tsx}`, `frontend/src/lib/i18n/i18n.test.ts`, `frontend/src/components/layout/LanguageMenu.tsx`

**Interfaces:**
- Produces: `type Locale = "es" | "en" | "fr" | "de"`; `LOCALES: readonly Locale[]`; `LOCALE_STORAGE_KEY = "nexus-locale"`; `resolveLocale(stored: string | null, languages: readonly string[]): Locale` (valid stored value wins; else first `languages` entry whose prefix before `-` is supported; else `"en"`); `type Messages = typeof en` (nested by section: `header`, `cue`, `ask`, `layers`, `start`, `common`); `messages: Record<Locale, Messages>`; `useLocale(): { locale: Locale; t: Messages; setLocale(l: Locale): void }` via `useSyncExternalStore` on `<html lang>`, server snapshot `"en"`; `setLocale` writes storage (try/catch) and sets `lang`.
- Copy: port every key of the mockup dictionary (lines 218-241) with descriptive names. Add: `common.synthetic` ("Synthetic example"), `header.signInSoon` ("Coming soon"), `header.themeToLight`, `header.themeToDark`, `header.language`, `common.skip` ("Skip to content"). Replace the final stats with true facts: `0` invented figures; `100 %` rows checked before any metric; `4` languages. Drop `v1`, `st1`, `st2` (timing and rule count).

- [ ] **Step 1: Write the failing tests**

```ts
expect(resolveLocale("de", ["es"])).toBe("de");
expect(resolveLocale("pt", ["fr-CA", "en"])).toBe("fr");
expect(resolveLocale(null, ["pt-BR"])).toBe("en");
test("every locale has exactly the English keys", () => { for (const l of LOCALES) expect(keyPaths(messages[l])).toEqual(keyPaths(messages.en)); });
test("no empty strings", () => { for (const l of LOCALES) for (const v of leaves(messages[l])) expect(v.trim()).not.toBe(""); });
test("French: narrow no-break space before ? ! : %", () => {
  for (const v of leaves(messages.fr)) { expect(v).not.toMatch(/[  ][?!:%]/); expect(v).not.toMatch(/[^\s ][?!:%](\s|$)/u); }
});
```
(The second French regex must ignore `%` and `:` that are not preceded by a word, for example times; adjust only if a real string needs it.)

- [ ] **Step 2: Run** `npm.cmd test` — Expected: FAIL.
- [ ] **Step 3: Implement the module, dictionaries and `LanguageMenu`** (globe button showing the code, `role="menu"` with four `menuitemradio` buttons, closes on outside click and Escape, returns focus to the button on Escape). The inline `BOOT_SCRIPT` from Task 2 already sets `lang` before paint.
- [ ] **Step 4: Run** tests, `tsc`, lint — Expected: clean.
- [ ] **Step 5: Commit** `feat: add four-language dictionaries and the language menu`

### Task 4: Shared header

**Files:**
- Modify: `frontend/src/components/layout/SiteHeader.tsx` (rewrite), `frontend/src/app/upload/page.tsx`, `frontend/src/app/layout.tsx` (skip link text from dictionary is not needed; keep English "Skip to content")

**Interfaces:**
- Consumes: `ThemeToggle`, `LanguageMenu`, `useLocale`, `useTheme`.
- Produces: `SiteHeader({ variant }: { variant?: "page" | "stage" })`. `"stage"` is fixed over the landing and exposes `data-onphoto` toggled by the engine (Task 7) through a forwarded ref: `SiteHeader` accepts `ref?: React.Ref<HTMLElement>` (React 19 ref-as-prop). Contents: wordmark (violet "N" tile + "NEXUS BI", links to `/`), glass nav pill (Product → `#act-ask`, How it works → `#act-layers`, Get started → `#act-start` on `/`; on `/upload` they link to `/#…`), `LanguageMenu`, `ThemeToggle`, "Sign in" rendered as a button with `aria-disabled="true"` and the tooltip `header.signInSoon`. Nav pill hidden under 820px.

- [ ] **Step 1: Implement** the header with styles ported from the mockup (lines 108-140).
- [ ] **Step 2: Verify** `tsc`, lint. Browser at 390 and 1440 on `/upload`: menu opens, closes on Escape and outside click, focus ring visible, theme toggles with one cross-fade.
- [ ] **Step 3: Commit** `feat: add the shared header with language and theme controls`

### Task 5: Landing assets

**Files:**
- Create: `frontend/public/landing/clouds-dark.jpg`, `frontend/public/landing/clouds-light.jpg`, `frontend/public/landing/CREDITS.md`, `frontend/src/components/landing/assets.ts`
- Modify: `frontend/next.config.ts`

**Interfaces:**
- Produces (`assets.ts`): `CLOUDS_DARK` and `CLOUDS_LIGHT` (static imports of the JPEGs, for `next/image`), `SLABS_VIDEO_URL`, `SLABS_POSTER_URL` (the two cloudfront URLs from the mockup lines 167), with the dev-only comment from Global Constraints.
- `next.config.ts`: `images.formats = ["image/avif", "image/webp"]`, `images.deviceSizes` includes `1280` and `1920`, `images.remotePatterns` allows `https://d2ol7oe51mr4n9.cloudfront.net/**`.

- [ ] **Step 1: Download** Unsplash photos `photo-1515253749616-f279444344a4` (dark) and `photo-1547737694-af7c0238463b` (light) at `w=2400&q=80&fm=jpg` with `curl.exe`. Record photographer, URL and "Unsplash License" in `CREDITS.md`.
- [ ] **Step 2: Write `assets.ts` and the config.**
- [ ] **Step 3: Verify** `tsc`, lint; `npm.cmd run build` succeeds.
- [ ] **Step 4: Commit** `chore: add landing photos and asset config`

### Task 6: Landing markup, static layout and cleanup

**Files:**
- Create: `frontend/src/components/landing/{Landing.tsx,LandingStage.tsx,AskDemo.tsx,ProgressDots.tsx,landing.css}`, `frontend/src/lib/usePrefersReducedMotion.ts`
- Modify: `frontend/src/app/page.tsx`, `frontend/src/app/globals.css` (remove old tokens, `hero-*` keyframes, component classes used only by deleted files)
- Delete: `src/components/sections/{Hero,Capabilities,PlannedCards}.tsx`, `src/components/layout/ScrollMotion.tsx`, `src/components/visualization/`, `src/app/lab/`, `src/app/design/` (the old design-system page, built on the sphere and the old palette)

**Interfaces:**
- Consumes: `SiteHeader variant="stage"`, `useLocale`, `useTheme`, assets from Task 5.
- Produces: `Landing()` (client component, default page content). `LandingStage` renders all four acts with section ids `act-nexus`, `act-ask`, `act-layers`, `act-start` and exposes element refs as `StageRefs` (type exported from `LandingStage.tsx`: `mask: HTMLCanvasElement; cue, photo, veil, top, ask, answer, engine, art, steps, card1, card2, final, header, progress: HTMLElement; video: HTMLVideoElement; stepItems: HTMLElement[]; dots: HTMLElement[]`). `AskDemo({ active }: { active: boolean })` types `t.ask.question` at 32 ms per char after 150 ms, shows the answer card 350 ms after the last char, resets when `active` goes false; the answer card shows `common.synthetic`. `usePrefersReducedMotion(): boolean` (`useSyncExternalStore`, server `false`).
- Layout: wrapper height `540vh`; stage `position: fixed; inset: 0; overflow: hidden; contain: strict`. With `data-static` (reduced motion): wrapper height auto, stage `position: relative`, each act a full-height section in normal flow, NEXUS shown with `background-clip: text` over the cloud photo, mask canvas not rendered. Under 820px: smaller type, glass cards hidden.
- Primary action "Upload a CSV" links to `/upload`; "See an example" links to `/upload#sample` (add `id="sample"` on the sample link in `UploadWorkspace.tsx`).

- [ ] **Step 1: Build the markup and `landing.css`** from the mockup (light-theme invert filter on the slabs, violet tint on dark clouds, faint grid behind act 3). Render the acts in their p = 0 state for now; `data-static` forced on until Task 7.
- [ ] **Step 2: Delete** the old files; fix imports; remove now-unused tokens from `globals.css`.
- [ ] **Step 3: Verify** `tsc`, lint, `npm.cmd test`, `npm.cmd run build`. Browser: `/` in static mode shows all four acts readable in both themes at 390 and 1440; `/upload` unchanged.
- [ ] **Step 4: Commit** `feat: replace the home page with the Sky + Layers landing markup`

### Task 7: Scroll engine

**Files:**
- Create: `frontend/src/components/landing/frame.ts`, `frontend/src/components/landing/frame.test.ts`, `frontend/src/components/landing/useScrollEngine.ts`
- Modify: `frontend/src/components/landing/Landing.tsx`

**Interfaces:**
- Consumes: `motion.ts`, `findZoomOrigin`, `zoomScaleNeeded`, `StageRefs`.
- Produces (`frame.ts`): `computeFrame(p: number, view: { w: number; h: number }, pointer: { x: number; y: number }, zoomNeed: number): FrameState`. `pointer` is smoothed and in −1..1. `FrameState` fields (numbers unless noted): `maskScale`, `maskOpacity`, `cueOpacity`, `photoX`, `photoY`, `photoScale`, `veilOpacity`, `topOpacity`, `topY`, `askOpacity`, `askY`, `askScale`, `askInteractive: boolean`, `askVisible: boolean` (a > 0.9 starts typing; a < 0.1 resets), `engineOpacity`, `artX`, `artY`, `artScale`, `artRotate`, `stepsOpacity`, `stepsY`, `activeStep: 0 | 1 | 2`, `cardsOpacity`, `card1X`, `card1Y`, `card2X`, `card2Y`, `tiltX`, `tiltY`, `finalOpacity`, `finalY`, `finalInteractive: boolean`, `headerOnPhoto: boolean`, `activeAct: 0 | 1 | 2 | 3`, `videoShouldLoad: boolean` (p > 0.3), `videoShouldPlay: boolean` (engineOpacity > 0). Every range and formula is the mockup's `frame()` (lines 317-371), with `maskScale = 1 + z^2.4 · zoomNeed`.
- Produces (`useScrollEngine.ts`): `useScrollEngine(refs: React.RefObject<StageRefs | null>, enabled: boolean): void`. Owns: one rAF loop with a dirty flag; pointer smoothing factor 0.08 (mockup lines 373-378); `measure()` on mount, resize and after `document.fonts.load("900 100px <family from --font-nexus>")`, which renders NEXUS on an offscreen canvas at `fontSize = min(W·0.27, H·0.6)`, extracts the X box (after the width of "NE") and calls `findZoomOrigin` / `zoomScaleNeeded`; mask drawing per frame (fill `--bg`, `destination-out` the scaled word, DPR capped at 2); re-reads `--bg` and redraws on theme change; sets `video.src` once when `videoShouldLoad`, `play()`/`pause()` on `videoShouldPlay` edges; loads the light photo 1.5 s after mount or on first switch to light. Cleans up listeners and the loop on unmount. Does nothing when `enabled` is false (reduced motion).

- [ ] **Step 1: Write the failing tests**

```ts
const v = { w: 1440, h: 860 }, c = { x: 0, y: 0 };
test("start", () => { const f = computeFrame(0, v, c, 120); expect(f.maskScale).toBe(1); expect(f.maskOpacity).toBe(1); expect(f.activeAct).toBe(0); expect(f.cueOpacity).toBe(1); });
test("mask scale never shrinks through act 1", () => { let prev = 0; for (let p = 0; p <= 0.22; p += 0.005) { const s = computeFrame(p, v, c, 120).maskScale; expect(s).toBeGreaterThanOrEqual(prev); prev = s; } });
test("mask gone and header on photo after act 1", () => { const f = computeFrame(0.23, v, c, 120); expect(f.maskOpacity).toBe(0); expect(f.headerOnPhoto).toBe(true); });
test("ask visible mid act 2, video loads but does not play", () => { const f = computeFrame(0.36, v, c, 120); expect(f.askVisible).toBe(true); expect(f.videoShouldLoad).toBe(true); expect(f.videoShouldPlay).toBe(false); });
test("act 3 steps advance", () => { expect(computeFrame(0.67, v, c, 120).activeStep).toBe(0); expect(computeFrame(0.75, v, c, 120).activeStep).toBe(1); expect(computeFrame(0.81, v, c, 120).activeStep).toBe(2); expect(computeFrame(0.75, v, c, 120).videoShouldPlay).toBe(true); });
test("end", () => { const f = computeFrame(1, v, c, 120); expect(f.finalOpacity).toBe(1); expect(f.finalInteractive).toBe(true); expect(f.activeAct).toBe(3); expect(f.askInteractive).toBe(false); });
test("back to top resets the ask demo", () => { expect(computeFrame(0.1, v, c, 120).askVisible).toBe(false); });
test("pointer moves the photo opposite to the cursor", () => { expect(computeFrame(0.3, v, { x: 1, y: 0 }, 120).photoX).toBeLessThan(0); });
```

- [ ] **Step 2: Run** `npm.cmd test` — Expected: FAIL.
- [ ] **Step 3: Implement `computeFrame`.**
- [ ] **Step 4: Run** tests — Expected: PASS.
- [ ] **Step 5: Implement `useScrollEngine`** and wire it in `Landing` (`enabled = !prefersReducedMotion`; remove the forced `data-static`). The apply step maps `FrameState` to the refs exactly as the mockup does; nav anchors scroll to the middle of their act's p range.
- [ ] **Step 6: Verify** tests, `tsc`, lint, build. Browser at 1440×860: scroll through all acts in both themes; no mask fragment at the act 1 → 2 boundary.
- [ ] **Step 7: Commit** `feat: add the scroll engine for the landing`

### Task 8: Verification, docs and milestone close

**Files:**
- Modify: `README.md`, `ARCHITECTURE.md`, `NEXUS_BI_ROADMAP.md` (status line), `CLAUDE.md` (status), memory file `project-nexus-bi-status.md`

- [ ] **Step 1: Run** `npm.cmd test`, `npx.cmd tsc --noEmit`, `npm.cmd run lint`, `npm.cmd run build`, and backend `backend\.venv\Scripts\python.exe -m pytest` (from `backend/`). Expected: all clean, 81 backend tests pass.
- [ ] **Step 2: Browser matrix** (`npm.cmd run build` + `npm.cmd start`): 390×844, 1440×860, 1887×912, 2560×900; both themes; all four languages on act 2 and act 4; screenshots at p = 0, 0.2, 0.22, 0.24, 0.5, 0.6, 0.75, 1 (cropped, downscaled). Check: no mask fragments, text readable, French spaces correct, theme reload without flash, resize mid-scroll at p = 0.15, reduced motion (emulated) shows static flow, keyboard Tab reaches every control with a visible ring, video pauses when scrolled back above act 3 (`video.paused === true`).
- [ ] **Step 3: Lighthouse** on the production build, mobile and desktop. Targets: LCP < 2.5 s, CLS < 0.1, no long tasks while scrolling (Performance panel trace). Record numbers in the commit message; if a target fails, fix or report it, never claim it.
- [ ] **Step 4: Update docs** (README: landing, themes, languages, how to run `npm.cmd test`; ARCHITECTURE: `src/components/landing`, `src/lib/i18n`, `src/lib/theme.ts`, dev-only video note).
- [ ] **Step 5: Commit** `feat: ship the Sky + Layers landing (hero redesign)` and tell the user to run /clear.

## Session split

This is too large for one session under the token rules. Session A: Tasks 1-5 (foundations, the site still shows the old landing). Session B: Tasks 6-8.
