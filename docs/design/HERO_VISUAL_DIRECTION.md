# Hero visual direction (draft, not approved)

Status: concept and timing approved by the user (2026-11-30). No code yet.

## 1. Inspiration reviewed

Six TikTok videos sent by the user, reviewed frame by frame (12 frames each).
Frames are kept locally only in `.playwright-mcp/` (third-party content, not committed).

| # | Source | What it shows | Take for NEXUS BI |
|---|--------|---------------|-------------------|
| 1 | revolutia.ai | List of tools: Dither, Ultramock, Backgrounds Supply, animation libs | Dither / halftone texture as an accent; nothing structural |
| 2 | netpilotstudio | Black ferrofluid morphs: hand, drop, logo, spikes, then parts assemble into a car | One object that changes shape between states |
| 3 | marcelodesignx | "Flat vs immersive": product on a podium inside a 3D scene; dither portrait with huge type | Depth and staging; big display type over imagery |
| 4 | webloved (Oryzo) | Dark product site; one 3D object stays on screen through every section; cinematic lighting | A persistent protagonist that travels with the scroll |
| 5 | gomore.studio | Scroll moves a continuous camera: city, building, into the room. Text reveals per phase; sans caps + serif italic | The key reference: scroll = camera movement, pinned sections |
| 6 | webloved (FIND) | Building in clouds; scroll zooms through the logo (text as a mask); dark list section with huge words and arrows | Zoom through type; big interactive list rows |

Common patterns:
- Scroll drives everything (camera, morph, text), not time-based autoplay.
- One protagonist object, persistent across sections.
- Pinned sections: the page stops scrolling while the scene advances.
- Large display type, staged text reveals, one accent serif italic.
- Dark, cinematic palette with a single warm or neon accent.

## 2. Proposed concept: "Scroll into the data"

The Intelligence Sphere is the protagonist. Scrolling moves the camera into it, and the
sphere changes state to tell the product story in four pinned acts:

1. **Idle** (hero): sphere rotates slowly, reacts to the cursor (nodes lean toward it).
2. **Upload**: camera pushes in; rows of a CSV stream into the sphere as particles.
3. **Analyze**: particles sort into clusters (categories); the orbital ring becomes a timeline.
4. **Insights**: clusters flatten and assemble into a small dashboard (bars, KPI cards),
   like the car assembling in video 2. Ends on the call to action.

Before M5 the acts use clearly labelled synthetic sample data. After M5 the same states
can be driven by the user's real dataset.

Typography: keep the current sans; add one serif italic for accent words (video 5).

## 3. Technical approach (to confirm)

- Reuse the existing WebGL2 sphere and its Canvas 2D fallback. Add a single
  `scrollProgress` (0 to 1) uniform per act.
- Scroll handling: GSAP ScrollTrigger (pinning) + Lenis (smooth scroll). Both are new
  dependencies and need approval. Alternative without dependencies: sticky sections +
  native scroll listener, with less polish.
- `prefers-reduced-motion`: no pinning, static frame per act.
- Mobile: fewer particles, shorter acts, no cursor reaction.
- Performance budget: 60 fps on a mid laptop; check against
  `docs/reviews/WEBGL2_PERFORMANCE_EVALUATION.md`.

## 4. Decisions (2026-11-30)

- When: after Milestone 5 (dashboard), when real data exists to drive the acts. Not in M2-M4.
- Dependencies: GSAP ScrollTrigger + Lenis approved (install only when this work starts).
- Scope of the first pass: not decided. Decide when the work starts.

## 5. More inspiration (2026-12-04)

Two Pinterest pins reviewed (frames captured locally, not committed):

- Coffee site (pin 911838255825483675): a coffee bean is the protagonist; on scroll it
  splits, turns to liquid, pours through a dripper and ends as latte art. Each section is
  a full screen with a large serif headline; the object switches sides between sections.
- Honey site (pin 621637554862912079): a 3D bee flies from section to section as the page
  scrolls; strong depth and parallax.

Takeaway for NEXUS BI: one protagonist (the sphere) that travels and transforms through
every section, not interactivity confined to the hero. Confirms section 2.

Interim pass done before M2: stronger pointer lean, hover and press zoom, drag to spin
with inertia, scroll-linked turn and zoom, hero parallax, scroll reveal of capabilities.
