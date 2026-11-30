# Milestone 1 — Independent review package

> Prepared for an independent reviewer who has no access to the repository, terminal or browser. All evidence below was produced on 2026-11-30 on one Windows laptop (Intel UHD Graphics, the default GPU), headless Chrome 158. Implementation commit: `a1123e1` (local, not pushed).

## 1. Objective

Replace the rejected first home page hero with the approved hybrid identity: the Intelligence Sphere with an orbital time ring, three floating interface cards marked Planned, the approved hero copy, a real `#capabilities` section, and a deliberate mobile layout. Remove the first hero.

## 2. Acceptance criteria and result

| Criterion | Result | Evidence |
|---|---|---|
| `/` renders the new hero with the approved copy unchanged | Met | `frontend/src/components/sections/Hero.tsx`; screenshots |
| Ring visibly behind the sphere on one half, in front on the other, in WebGL2 and Canvas 2D | Met | `screenshots/ring-static-and-motion-webgl2.jpg`; pixel comparison (section 8) |
| Cards carry the Planned badge, no business figures | Met | `PlannedCards.tsx`; screenshots |
| Call to action scrolls to a real `#capabilities` | Met | `a11y.mjs`: hash `#capabilities`, section top 16 px from the viewport top after the click |
| Reduced motion: no rotation, no ring movement, page complete | Met | `results-reduced-motion.json`: Canvas 2D, `running: false`, 0 frames at all widths; `screenshots/home-1440-reduced-motion.jpg` |
| No horizontal overflow at 1440, 768, 390 px | Met | `results-dev.json`, `results-production.json`: `overflow: false` |
| Text contrast WCAG AA (calculated), visible keyboard focus | Met | Section 10; `a11y.mjs` focus results |
| At least 60 fps with the ring on the default GPU; fallbacks still work | Met | 143.8 to 144.3 fps on the page; Canvas 2D fallback measured (section 9) |
| First hero files and styles deleted, nothing references them | Met | `git show --stat a1123e1`; `grep` for `strand`, `flow-mask`, `components/flow` returns nothing |
| Lint and build pass; no console errors at the three widths | Met | Section 7 |
| Local commit, nothing pushed | Met | `a1123e1`, `main` ahead of `origin/main` by 5 |

## 3. Files

Created: `frontend/src/components/sections/PlannedCards.tsx`, `frontend/src/components/sections/Capabilities.tsx`, this folder.

Modified: `sphere-engine.ts` (ring layer), `sphere-webgl.ts` (ring in the shader), `sphere-canvas.ts` (buffer capacity), `Hero.tsx`, `app/page.tsx`, `app/globals.css`, `app/design/page.tsx` (ring count row; colour shares computed over sphere particles only), `SiteFooter.tsx` (repository link), `frontend/README.md` (template text replaced), root `README.md`, `ARCHITECTURE.md`, `NEXUS_BI_ROADMAP.md`.

Deleted: `components/flow/FlowBackdrop.tsx`, `components/flow/strands.ts`, the `.strand`, `.flow-mask` and `strand-in` styles, the five unused template SVGs in `frontend/public/`.

Dependencies added or removed: none.

## 4. Architecture decisions

1. **The ring is particle data, not a second renderer.** It is a fourth layer (`LAYER_RING`) appended to `SphereData`, so it flows through the existing projection, buckets, passes and adaptive thinning in both renderers. Alternative rejected: separate ring geometry per renderer, which would double the code that must stay in step.
2. **Depth without a depth buffer.** The sphere is a translucent particle cloud with additive blending, so true occlusion does not exist. The far half of the ring is dimmed where it falls inside the sphere's projected disc (`smoothstep(0.9, 1.08, distance)`, down to 10%), and drawn in the "behind" pass. The near half is drawn in the additive "front" pass, larger by perspective.
3. **The approved sphere is unchanged.** Ring particles use their own random seed and are generated after the sphere. Sphere drawing order and drift are generated exactly as before; ring entries are interleaved evenly into the drawing order so thinning keeps the same share of each.
4. **Timeline, not decorative orbit.** Open arc (7% gap), 60 graduation marks with every fifth longer and gold, brightness fading from a leading gold "now" mark to the oldest end. It turns with the sphere plus one extra turn per 240 s, so the two read as separate objects.
5. **Cards without blur.** `backdrop-filter` over an animated canvas re-blurs every frame. Cards use an 82% opaque surface; text contrast was calculated for the worst case.
6. **Small screens:** one card in the page flow, overlapping the canvas halo below the sphere; sphere first, then text. The stage is 112% of the column (centred with negative margins) so the sphere is not tiny on a phone; the hero clips horizontal overflow.
7. **Capabilities numbered** because they are the product workflow in order (each needs the previous one), shown as hairline rows on the paper surface, not as cards.

## 5. Key code

Engine, inside `projectSphere()` (CPU path, also used by Canvas 2D):

```ts
if (layer === LAYER_RING) {
  let ringAlpha = RING_ALPHA * data.fade[i] * breathLight;
  const front = z2 >= 0;
  if (!front) {
    const fromCentre = Math.hypot(x1, y2) * perspective;
    const uncovered = smoothstep(0.9, 1.08, fromCentre);
    ringAlpha *= (RING_OCCLUDED + (1 - RING_OCCLUDED) * uncovered) * RING_FAR;
  }
  out.alpha[k] = clamp(ringAlpha * TONE_GAIN[data.tone[i]], 0.05, 0.92);
  out.radius[k] = clamp(data.size[i] * sizeFactor * perspective * thinning, 0.4, 3.4);
  out.group[k] = front ? 1 : 0;
  ...
  continue;
}
```

Vertex shader (WebGL2 path), same formula; constants injected from the engine:

```glsl
if (layer == 3) {
  float ringAlpha = RING_ALPHA * aDrift.z * uMotion.z;
  behind = z2 < 0.0;
  if (behind) {
    float uncovered = smoothstep(0.9, 1.08, length(vec2(x1, y2)) * perspective);
    ringAlpha *= (RING_OCCLUDED + (1.0 - RING_OCCLUDED) * uncovered) * RING_FAR;
  }
  alpha = clamp(ringAlpha * uToneGain[tone], 0.05, 0.92);
  radius = clamp(aMisc.x * uFrame.z * perspective * uFrame.w, 0.4, 3.4);
} else { /* unchanged sphere lighting */ }
```

The ring's own turn is a rotation about the vertical axis applied in object space before the view rotation, in both paths (`uRing` = cos and sin of `2π·t/240`). The per-particle fade is a new vertex attribute (`aDrift.z`; stride 12 → 13 floats).

## 6. Particle counts

| Quality (canvas width) | Sphere (unchanged) | Ring (new) | Total |
|---|---|---|---|
| High (560 px and wider) | 16,000 | 1,500 | 17,500 |
| Medium (400 to 559 px) | 8,000 | 1,000 | 9,000 |
| Low (under 400 px) | 3,500 | 700 | 4,200 |

## 7. Tests actually executed

| Check | Command | Result |
|---|---|---|
| Type check | `npx tsc --noEmit -p .` | No errors |
| Lint | `npm.cmd run lint` | No errors |
| Production build | `npm.cmd run build` | Success; routes `/`, `/design`, `/lab/sphere-benchmark` static |
| `/lab` in production | `curl` after `npm.cmd run start` | 404 |
| Home page, 3 widths, dev server | `home-check.mjs` | No overflow, no console problems, WebGL2 running |
| Home page, 3 widths, production server | `home-check.mjs --tag prod` | No overflow, no console problems, 3 cards at 1440, 1 card at 768 and 390 |
| Reduced motion, 3 widths | `home-check.mjs --reduced` | Canvas 2D, not running, 0 frames, no console problems |
| Keyboard and anchor | `a11y.mjs` | See section 10 |
| Renderer equivalence | `smoke.mjs` + `compare_visual.py` (from `../webgl2-experiment/`) | Section 8 |
| Frame rate per renderer | `bench.mjs` with `cfg-ring.json` | Section 9 |

There are still no automated unit or end-to-end tests in the repository (planned for Milestone 9). The checks above are scripts run by hand against a local server.

## 8. Visual equivalence of the two renderers (with the ring)

The same pose rendered by WebGL2 and Canvas 2D, compared pixel by pixel (method: `docs/reviews/WEBGL2_PERFORMANCE_EVALUATION.md`, section 4.8). Before the ring the PSNR range was 32.9 to 35.5 dB.

| Particles | Mode | PSNR | Luminance correlation |
|---|---|---|---|
| 16,000 + 1,500 | static | 32.2 dB | 0.990 |
| 16,000 + 1,500 | motion (t = 12.5 s) | 32.6 dB | 0.992 |
| 8,000 + 1,000 | static | 34.5 dB | 0.991 |
| 8,000 + 1,000 | motion | 34.1 dB | 0.991 |
| 3,500 + 700 | static | 34.5 dB | 0.990 |
| 3,500 + 700 | motion | 34.2 dB | 0.990 |

The largest size is 0.7 dB below the previous lowest value; correlation is unchanged. The likely reason is that the ring adds thin, bright, 1 to 2 px features, where the two renderers' anti-aliasing differs most. This is an explanation, not a measured cause. Comparison images (`compare_*.png`) were produced by the script but are not included here.

## 9. Performance

Method: in-page `requestAnimationFrame` count over 3 s on the real home page (`home-check.mjs`); and the lab harness for each renderer forced (`bench.mjs`, 8 s per scenario, 736 px canvas, DPR 1). Display refresh rate: 144 Hz.

| Measurement | Result |
|---|---|
| Home page, WebGL2, 1440 / 768 / 390 px | 143.8 to 144.3 fps, adaptive step 0 (all particles) |
| Harness, WebGL2, 17,500 particles | 144.1 fps |
| Harness, Canvas 2D fallback, 17,500 particles, no thinning | 12.8 fps (the component's adaptive thinning would reduce the particles, then stop on the still image) |
| Harness, Canvas 2D fallback, 4,200 particles | 31.2 fps |

Not measured in this milestone: the `--disable-gpu` software path with the ring, real phones, Safari, Firefox, the RTX 3050 GPU.

## 10. Accessibility

- Keyboard order: skip link, wordmark, "See what's planned", "Source code on GitHub". Each shows a 2 px ice outline (`:focus-visible`). On the paper section the focus colour switches to deep cobalt (existing rule).
- Headings: one H1 (hero), H2 "Planned capabilities", five H3.
- Landmarks: header, main, two labelled sections, footer.
- The sphere is decorative (`aria-hidden`); the cards' text stays readable to screen readers as a labelled list.
- Card text contrast, WCAG formula, over the card surface: typical background bone 15.2:1, bone soft 9.3:1; worst case (a white particle behind the card) bone 8.7:1, bone soft 5.3:1. Paper section colours were already calculated on `/design`.
- Reduced motion: hero text and card fades are disabled; the sphere is a still Canvas 2D image including the ring.

Not done: a screen-reader session, and an automated rule engine scan.

## 11. Screenshots

`screenshots/` (development server; the round "N" at the bottom left is the Next.js development indicator, absent in production):

- `home-1440.jpg`, `home-768.jpg`, `home-390.jpg`: first screen at each width.
- `home-1440-reduced-motion.jpg`: still sphere with ring.
- `capabilities-390.jpg`: the paper section on a phone.
- `ring-static-and-motion-webgl2.jpg`: the sphere canvas at the approved static pose and at t = 12.5 s.

Capture note: full-page captures (`captureBeyondViewport`) dropped two of the three cards that sit over the WebGL canvas. A check at a 1440 × 2200 viewport confirmed all three cards render (`display: block`, opacity 1). Viewport captures are used as evidence.

## 12. Security considerations

No user input, no network calls, no secrets, no new dependencies. The footer links to the public repository. `/lab` stays development only (404 in production).

## 13. Known limitations

- Ring depth is an approximation (dimming inside the disc), not real occlusion; the near half over the sphere is subtle because both are additive light.
- Verified only in headless Chrome on one machine; no real phone, Safari or Firefox.
- The shader and the CPU projection are still kept in step by hand; the pixel comparison is a manual script.
- The hero headline uses a new `text-hero` size; very wide screens above 1440 px were not checked.

## 14. Technical debt

- Automate the renderer pixel comparison and the home page checks (Milestone 9).
- `docs/reviews/WEBGL2_PERFORMANCE_EVALUATION.md` describes particle counts without the ring; its measurements stay valid for the sphere alone.

## 15. Git

Commits on `main`, local only: `d129d4a`, `62248c8`, `a1123e1` (this milestone), plus this review document. `main` is ahead of `origin/main`. Nothing has been pushed; pushing needs the owner's authorisation.

## 16. Recommended next milestone

Milestone 2, Application Architecture: the frontend calls `GET /api/v1/health` and shows the answer; backend settings from environment variables, narrow CORS, consistent error format, `.env.example`; `pytest` and the first API tests.
