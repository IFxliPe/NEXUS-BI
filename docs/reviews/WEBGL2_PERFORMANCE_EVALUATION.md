# WebGL2 performance evaluation for the Intelligence Sphere

| | |
|---|---|
| **Date** | 2026-11-30 |
| **Status** | Experiment finished. The hybrid migration it recommended was authorised and implemented on 2026-11-30; see section 12. Sections 1 to 11 describe the experiment as it was run, before the migration. |
| **Question** | Does WebGL2 give a meaningful performance improvement over the current Canvas 2D sphere? |
| **Answer** | Yes, by a large margin on every measurement. Recommendation: **hybrid, WebGL2 first with the Canvas 2D path as fallback** (section 9). |

## 1. Summary

The production sphere (Canvas 2D) cannot animate smoothly at the approved particle density on the test machine. A WebGL2 prototype that reproduces the same sphere runs at the display's refresh rate (about 144 Hz) with a large margin.

| Measurement (16,000 particles, 736 px, 1x) | Canvas 2D | WebGL2 |
|---|---|---|
| Frames per second (real time) | **13.9** | **143.9** (display limit) |
| Frame time, p95 | 97.3 ms | 7.1 ms |
| Frame time, p99 | 118.1 ms | 7.2 ms |
| Maximum frames per second the renderer could deliver, not limited by the display | 16.4 | 312 (conservative) |
| GPU time per frame (WebGL timer queries) | not measurable | 0.65 ms |
| Main-thread JavaScript per frame | 15.4 ms | 0.20 ms |

The same ratio holds at 3,500 and 8,000 particles, at 2x pixel density, at the real production sizes, and over 45 seconds of continuous rendering. The WebGL2 image matches the Canvas 2D image closely (luminance correlation 0.99, PSNR 33 to 35 dB).

Two results that change how the fallback should be designed:

- On a machine without a GPU, WebGL2 over the Windows software renderer was **still about 3 times faster** than Canvas 2D at 16,000 particles. A rule that rejects every software renderer is too conservative (section 5).
- Canvas 2D is slow even at the smallest tier. At 3,500 particles and 358 px (the phone tier) it reached only 22.7 fps.

## 2. What was built, and how to remove it

As run, the experiment was isolated and nothing in the product imported it. **After the migration (section 12) the prototype's renderer became part of the product and the `experimental/` folder no longer exists.** The table below describes the experiment as it was run.

| File | Purpose |
|---|---|
| `frontend/src/components/visualization/experimental/sphere-webgl.ts` | The WebGL2 prototype: shaders, buffers, context-loss handling, support detection, optional GPU timer queries. |
| `frontend/src/app/lab/sphere-benchmark/harness.ts` | Runs either renderer behind one interface, with the same data, view and loop. Exposes `window.__bench`. |
| `frontend/src/app/lab/sphere-benchmark/page.tsx` | The page that hosts the harness. It also has a manual mode (section 11). |
| `frontend/src/app/lab/layout.tsx` | Marks everything under `/lab` as not indexable. |
| `docs/reviews/webgl2-experiment/*` | The measurement scripts (Chrome DevTools Protocol, Windows counters, pixel comparison). |

**To remove the experiment:** delete `frontend/src/components/visualization/experimental/`, `frontend/src/app/lab/` and `docs/reviews/webgl2-experiment/`. No other file refers to them.

**Production files that were not modified:** `sphere-engine.ts`, `sphere-canvas.ts` and `IntelligenceSphere.tsx` (last written before the experiment started). No dependency was added. In the production build, the pages `/` and `/design` do not load any WebGL code; only `/lab/sphere-benchmark` does.

### How the prototype works

The particle data (positions, normals, size, layer, tone, drift) is uploaded to the GPU once, in the engine's shuffled order. Each frame the CPU sends about 20 numbers and issues four draw calls. The vertex shader performs what `projectSphere()` does on the CPU: rotation, perspective, lighting, breathing, the drifting particles, the brightness band and the thinning by fraction. The fragment shader draws an antialiased round point. The two passes keep the Canvas 2D semantics: particles behind the sphere use normal blending, and particles in front use additive blending. A third pass draws the faint glow of the bright particles. A full-screen triangle draws the ambient glow.

The lighting and motion constants are private in `sphere-engine.ts`, so the prototype **mirrors** them. That is a risk in a migration, so it was verified by comparing pixels (section 4.8), and a migration must export the constants and read them from one place.

## 3. Method

### Environment

| | |
|---|---|
| Browser | Chrome 158.0.8127.37, headless (`--headless=new`), controlled through the Chrome DevTools Protocol |
| OS and hardware | Windows 11, a laptop with an Intel UHD Graphics iGPU and an NVIDIA GeForce RTX 3050 Laptop GPU |
| GPU actually used | **Intel UHD Graphics**, through ANGLE and Direct3D 11 (reported by `WEBGL_debug_renderer_info`). Headless Chrome did not use the NVIDIA GPU even with `powerPreference: "high-performance"`. Canvas 2D ran on the same adapter. |
| Server | The Next.js development server already running on the machine. The render loops do not use React, so React's development overhead does not apply to them. |
| Display refresh | About 144 Hz (frame time of 6.9 ms in an empty page) |

### What was compared

Both renderers use **the same** data (`createSphereData`), view function (rotation and nod as in the production component), loop, time steps, particle counts and canvas size. The motion is on (breathing, band, drift) and the adaptive thinning is off (`fraction = 1`), so each renderer draws every particle. The Canvas 2D renderer is the production code (`projectSphere` + `createSphereRenderer`), unmodified.

| Variable | Values |
|---|---|
| Particles | 3,500, 8,000, 16,000 (the three production tiers) |
| Canvas size | 736 px for the main comparison. Production tier sizes (358 px and 478 px) were measured separately. |
| Pixel density | 1x, and 2x for the largest case |
| Run length | 15 seconds per scenario (45 seconds for the sustained test). The first 10 frames are discarded. |
| Order | Renderers alternate (Canvas 2D, WebGL2, Canvas 2D, ...) so machine warm-up does not favour either one. |
| Isolation | Every scenario starts from a fresh page load. |

### How each metric was obtained

| Metric | Source |
|---|---|
| FPS, mean, p50, p95, p99, max frame time | `requestAnimationFrame` timestamps inside the page. |
| Throughput (milliseconds per frame without display limit) | Back-to-back frames, each forced to finish (`getImageData` 1x1 for Canvas 2D, `readPixels` 1x1 for WebGL2). |
| JavaScript time per frame | `performance.now()` around the render call. |
| GPU time per frame | WebGL only: `EXT_disjoint_timer_query_webgl2`. Canvas 2D offers no equivalent. |
| Main-thread load | Chrome `Performance.getMetrics` (`TaskDuration`, `ScriptDuration`) over the run. |
| Process CPU | `SystemInfo.getProcessInfo`, change of CPU time per process type over the run. |
| GPU utilisation | Windows performance counters, `GPU Engine(pid_*)\Utilization Percentage`, 1 s samples, GPU process only. |
| GPU memory | Windows counter `GPU Process Memory(pid_*)\Shared Usage`, GPU process only. |
| JavaScript heap | `performance.memory.usedJSHeapSize`. |
| Initialisation | `performance.now()` around renderer creation; the first frame is timed separately. |
| Visual similarity | Both canvases are exported as PNG from the same page and compared pixel by pixel (mean difference, PSNR, correlation). |

## 4. Results

All values below are **measured** unless stated. Section 7 lists what was estimated or could not be measured.

### 4.1 Real-time frame rate and frame-time consistency

736 px, 1x unless stated. The WebGL2 rate is capped by the display (about 144 Hz), so it shows "at least this much", not the maximum.

| Particles | Renderer | FPS | Frame time mean | p50 | p95 | p99 | max | Frames over 20 ms |
|---|---|---|---|---|---|---|---|---|
| 3,500 | Canvas 2D | 28.8 | 34.7 ms | 34.7 | 48.4 | 49.1 | 62.5 | 423 of 423 |
| 3,500 | WebGL2 | 143.9 | 6.95 ms | 6.9 | 7.1 | 7.6 | 13.9 | 0 of 2,150 |
| 8,000 | Canvas 2D | 20.4 | 49.0 ms | 48.6 | 69.3 | 76.5 | 90.1 | 299 of 299 |
| 8,000 | WebGL2 | 143.9 | 6.95 ms | 6.9 | 7.1 | 7.3 | 20.7 | 1 of 2,150 |
| 16,000 | Canvas 2D | 13.9 | 72.2 ms | 69.4 | 97.3 | 118.1 | 125.0 | 196 of 197 |
| 16,000 | WebGL2 | 143.9 | 6.95 ms | 6.9 | 7.1 | 7.2 | 13.9 | 0 of 2,150 |
| 16,000 at 2x | Canvas 2D | 7.7 | 129.7 ms | 125.0 | 166.8 | 180.5 | 201.3 | 109 of 109 |
| 16,000 at 2x | WebGL2 | 144.1 | 6.94 ms | 6.9 | 7.1 | 7.2 | 7.3 | 0 of 2,152 |

At the production tier sizes (2x):

| Tier | Renderer | FPS | p95 | p99 | max |
|---|---|---|---|---|---|
| Phone: 3,500 particles, 358 px | Canvas 2D | 22.7 | 49.3 ms | 56.7 | 69.8 |
| Phone: 3,500 particles, 358 px | WebGL2 | 144.1 | 7.3 ms | 7.8 | 8.6 |
| Tablet: 8,000 particles, 478 px | Canvas 2D | 22.9 | 55.5 ms | 76.5 | 208.3 |
| Tablet: 8,000 particles, 478 px | WebGL2 | 144.1 | 7.1 ms | 7.2 | 7.6 |

Canvas 2D does not reach 30 fps in any of the six cases. WebGL2 stays flat at the display rate, and its tail is tight (p99 within 0.1 to 0.7 ms of the mean in all but one case).

### 4.2 Throughput without the display limit

Back-to-back frames, each forced to complete. This is the cost of one frame, including the 1x1 readback used to force completion, so it **understates** WebGL2's real headroom.

| Particles | Renderer | ms per frame (mean) | p95 | Equivalent FPS |
|---|---|---|---|---|
| 3,500 | Canvas 2D | 23.1 | 34.5 | 43 |
| 3,500 | WebGL2 | 2.66 | 3.6 | 376 |
| 8,000 | Canvas 2D | 30.1 | 36.5 | 33 |
| 8,000 | WebGL2 | 2.30 | 3.1 | 435 |
| 16,000 | Canvas 2D | 61.1 | 84.2 | 16 |
| 16,000 | WebGL2 | 3.20 | 3.9 | 313 |
| 16,000 at 2x | Canvas 2D | 100.4 | 124.0 | 10 |
| 16,000 at 2x | WebGL2 | 3.76 | 4.6 | 266 |

Canvas 2D cost grows with the particle count (about 23, 30, 61 ms). WebGL2 cost barely changes (2.3 to 3.2 ms).

### 4.3 Where the time goes

Main-thread JavaScript per frame (mean, p95):

| Particles | Canvas 2D | WebGL2 |
|---|---|---|
| 3,500 | 4.7 ms, 7.3 | 0.24 ms, 0.5 |
| 8,000 | 8.4 ms, 12.1 | 0.23 ms, 0.5 |
| 16,000 | 15.4 ms, 22.4 | 0.20 ms, 0.4 |
| 16,000 at 2x | 15.7 ms, 25.6 | 0.23 ms, 0.4 |

GPU time per frame, WebGL2 only (timer queries, mean, p95): 0.27 ms, 0.28 (3,500), 0.38 ms, 0.44 (8,000), 0.65 ms, 1.17 (16,000), 1.11 ms, 1.76 (16,000 at 2x). The largest case uses about 7% of a 60 fps frame budget (16.7 ms).

### 4.4 CPU and GPU workload

| Case | Renderer | Renderer main thread busy | Script share | GPU process CPU (% of one core) | GPU 3D engine utilisation (mean, max) |
|---|---|---|---|---|---|
| 3,500 | Canvas 2D | 15.5% | 12.9% | 104 | 10.2%, 15.9 |
| 3,500 | WebGL2 | 14.1% | 4.4% | 58 | 15.0%, 17.5 |
| 8,000 | Canvas 2D | 18.0% | 16.1% | 102 | 10.4%, 14.8 |
| 8,000 | WebGL2 | 13.6% | 4.3% | 58 | 16.2%, 18.7 |
| 16,000 | Canvas 2D | 21.6% | 19.9% | 101 | 9.1%, 10.9 |
| 16,000 | WebGL2 | 12.3% | 3.6% | 57 | 20.0%, 22.8 |
| 16,000 at 2x | Canvas 2D | 12.5% | 11.5% | 101 | 16.9%, 20.4 |
| 16,000 at 2x | WebGL2 | 14.7% | 4.3% | 67 | 32.8%, 37.4 |

How to read this table:

- **Canvas 2D is limited by the browser's GPU process, not by JavaScript.** During every Canvas 2D run, the GPU process used about one full CPU core (101 to 104%) while the GPU itself was only 9 to 17% busy. The renderer's main thread was not saturated. This is an inference from these numbers: the work of turning thousands of canvas paths into GPU commands runs on one thread of the GPU process and is the bottleneck. That also explains why reducing JavaScript time alone would not rescue Canvas 2D.
- **WebGL2 produces 5 to 19 times more frames with less CPU.** The GPU process used 57 to 67% of one core and the script share fell from 12 to 20% to about 4%. The main thread stays around 12 to 15% for both because a canvas animating at 144 Hz keeps the compositor busy whatever it draws.
- **GPU utilisation is higher for WebGL2 only because it draws many more frames.** Per frame, derived by dividing the utilisation by the frame rate, the WebGL2 frame needs about 3.4, 4.5, 4.7 and 9.6 times less GPU-engine time than the Canvas 2D frame (3,500, 8,000, 16,000, and 16,000 at 2x). This derived figure uses process-wide counters sampled once per second, so treat it as an order of magnitude.
- On a 60 Hz display, WebGL2 would run at 60 fps, so these utilisation figures would be roughly 2.4 times lower (estimate).

### 4.5 Initialisation

| Case | Renderer | Renderer init | First frame | Time to first frame |
|---|---|---|---|---|
| 3,500 (first scenario of the run, cold) | Canvas 2D | 1.7 ms | 249.9 ms | 252 ms |
| 3,500 (first scenario of the run, cold) | WebGL2 | 208.2 ms | 6.5 ms | 215 ms |
| 8,000 | Canvas 2D | 0.7 ms | 119.8 ms | 121 ms |
| 8,000 | WebGL2 | 49.4 ms | 3.8 ms | 53 ms |
| 16,000 | Canvas 2D | 0.8 ms | 124.2 ms | 125 ms |
| 16,000 | WebGL2 | 44.8 ms | 4.7 ms | 50 ms |
| 16,000 at 2x | Canvas 2D | 0.5 ms | 193.5 ms | 194 ms |
| 16,000 at 2x | WebGL2 | 48.6 ms | 6.1 ms | 55 ms |

Particle generation is the same for both and is **not** included: 86 to 93 ms (3,500), 121 to 125 ms (8,000), 177 to 182 ms (16,000), measured on the main thread. The first row of each renderer includes cold-start costs (the first WebGL context in the process took about 208 ms; the first Canvas 2D draw about 250 ms). Once warm, WebGL2 has a higher initialisation cost (about 45 to 50 ms for the context and the shaders) and a much lower per-frame cost, so its first image appears about 2.5 times sooner at 16,000 particles.

### 4.6 Memory

| Item | Result |
|---|---|
| JavaScript heap | Not a reliable signal in single runs: values moved between -0.9 and +2.2 MB, and one pre-run reading of 18 MB reflects garbage-collection timing. Across 60 create-and-destroy cycles the heap grew by 0.5 MB (WebGL2) and 0.4 MB (Canvas 2D), see 4.9. |
| GPU process memory (shared, Windows counter, whole process) | Idle page about 22 to 25 MB. With a 736 px sphere at 1x about 29 to 33 MB for **both** renderers. At 2x about 57 MB (Canvas 2D) and 59 MB (WebGL2). The canvas back buffer dominates, and it is the same size for both. Dedicated GPU memory is 0 (integrated GPU). |
| WebGL particle buffer | 164 KB, 375 KB and 750 KB for 3,500, 8,000 and 16,000 particles. This is the size of the data uploaded (calculated from the array), not a counter reading. |

WebGL2 does not use meaningfully more memory than Canvas 2D in this test.

### 4.7 Sustained rendering (45 seconds, 16,000 particles, 736 px, 1x)

| | Canvas 2D | WebGL2 |
|---|---|---|
| Mean FPS | 12.5 | 144.1 |
| p95 / p99 / max frame time | 111.2 / 118.6 / 132.0 ms | 7.1 / 7.2 / 7.7 ms |
| First third vs last third (FPS) | 12.9 vs 13.2 | 144 vs 144 |
| Per-second FPS range | 9 to 16 | 144 to 144 |

Canvas 2D oscillates between 9 and 16 fps in a repeating pattern (dips of about 4 seconds roughly every 12 seconds; the cause was not investigated). WebGL2 does not move at all. Neither renderer degraded over time.

### 4.8 Visual equivalence

Both PNGs come from the real canvases, composited over the page colour. Static pose and animated pose at 12.5 s, at each tier size.

| Particles (size) | Mode | Mean difference (0 to 255) | PSNR | Luminance correlation | Brightness ratio WebGL2 / Canvas 2D |
|---|---|---|---|---|---|
| 16,000 (736 px) | static | 1.40 | 32.9 dB | 0.9915 | 1.044 |
| 16,000 (736 px) | motion | 1.41 | 33.4 dB | 0.9929 | 1.042 |
| 8,000 (480 px) | static | 1.17 | 35.1 dB | 0.9914 | 1.043 |
| 8,000 (480 px) | motion | 1.24 | 34.8 dB | 0.9918 | 1.045 |
| 3,500 (320 px) | static | 1.14 | 35.5 dB | 0.9917 | 1.039 |
| 3,500 (320 px) | motion | 1.20 | 35.3 dB | 0.9921 | 1.042 |

The composition, colours, lighting, back and front layering, drifting particles and the brightness band all match. The differences are limited to the antialiased edges of individual particles (the amplified difference image shows only particle outlines). WebGL2 is about 4% brighter on average. Two known causes: Canvas 2D quantises opacity into 20 levels and WebGL2 does not, and the antialiasing of a circle differs between a canvas path and a shader. Neither was tuned. This is a visual judgement the project owner should confirm by eye; the numbers say the images are very close, not identical.

### 4.9 Behaviour, robustness and clean-up

| Check | Result |
|---|---|
| WebGL2 available (this machine) | Yes. Maximum point size 1,024 px. Timer queries available. |
| WebGL2 reported unavailable (simulated) | The harness falls back to Canvas 2D, with reason `unsupported`, and the sphere still draws. No console messages. |
| Software renderer, strict rule (`failIfMajorPerformanceCaveat: true`) | Chrome run with `--disable-gpu`: detected as `software-renderer` (the Windows basic render driver) and the fallback to Canvas 2D was used. |
| 60 create-and-destroy cycles | WebGL2: 60 of 60 succeeded as WebGL2, 0 failures, no "too many active WebGL contexts" message. Heap +0.5 MB. GPU shared memory went from 35.8 MB to 19.4 MB (no growth). Canvas 2D: 60 of 60, heap +0.4 MB. |
| Context loss and restore (forced with `WEBGL_lose_context`) | Recovered twice in a row. Drawing resumed and the image was the same size as before (337,638 vs 335,474 bytes of PNG). 144 fps after the restore. |
| Resize | 736, 480, 320, 736, 240 px: the canvas pixel size followed the CSS size times the pixel ratio each time, and every size drew a non-blank image. |
| Pixel ratio 2 | Canvas 1472 x 1472 px for 736 CSS px. |
| Console messages | **One bug of mine was found and fixed** (section 6). After the fix: no WebGL errors or warnings in any run. The only message left is a Chrome warning raised by the benchmark itself (Canvas 2D `getImageData` readbacks); the production code never reads pixels. |

### 4.10 Devices without a GPU (Chrome with `--disable-gpu`)

All at 736 px, 1x. The display refresh in this mode is about 60 Hz.

| Particles | Renderer used | FPS | p95 | Throughput |
|---|---|---|---|---|
| 3,500 | Canvas 2D (what the strict rule falls back to) | 52.7 | 33.4 ms | 14.2 ms per frame |
| 3,500 | WebGL2 forced over the software renderer | 59.9 | 16.8 ms | 8.1 ms per frame |
| 16,000 | Canvas 2D (what the strict rule falls back to) | 15.3 | 83.4 ms | 53.4 ms per frame |
| 16,000 | WebGL2 forced over the software renderer | 49.4 | 33.4 ms (max 66.7) | 13.1 ms per frame |

Even with the GPU's work executed on the CPU, WebGL2 was 1.1 times faster at 3,500 particles and **3.2 times faster at 16,000**. This is one software renderer (Microsoft's WARP). Other ones (for example SwiftShader or llvmpipe on other systems) were not tested and can behave differently.

## 5. Fallback strategy

The prototype contains the pieces. The strategy below uses them, and corrects one rule.

1. **Reduced motion.** Draw the approved static sphere with the existing Canvas 2D renderer, once. Do not create a WebGL context at all. (A single static frame costs about 120 ms for 16,000 particles, paid once.)
2. **Detect, then create.** Try `getContext("webgl2")`. If it returns `null`, or creation or shader compilation throws, use the Canvas 2D path (the current component, unchanged, including its adaptive thinning and its fall-back to a static image).
3. **Software renderers: do not reject them by name.** The prototype's `detectWebgl2()` rejects software renderers (`failIfMajorPerformanceCaveat: true`, plus a name check). The measurements in 4.10 show that this is wrong for at least Windows' software renderer: WebGL2 was faster than Canvas 2D there. Recommended instead: create the context without that flag and rely on a runtime check. If the frame time stays above the threshold the current component already uses (about 21 ms) after the settle period, reduce the particle fraction (the shader already supports it), and if that is still too slow, stop and show the static image. This reuses logic that is already built and tested.
4. **Context loss.** Keep the handlers written in the prototype: call `preventDefault()` on `webglcontextlost`, pause drawing, and rebuild the program, buffers **and extensions** on `webglcontextrestored`. If the context is not restored within a few seconds, switch to the Canvas 2D static image.
5. **Unchanged behaviours.** Pause when off screen or when the tab is hidden; no pointer tracking on touch devices; a clean-up that releases the context (`loseContext()`), buffers and the program (the prototype's `dispose()` passed 60 cycles without growth).
6. **Capability check.** Require a maximum point size of at least 64 px (this machine reports 1,024). The largest particle in the sphere is under 8 px across at 2x.

## 6. Problems found during the experiment

These are recorded because they affect a migration.

1. **A stale extension after context loss.** The first version of the prototype kept using the GPU timer extension object obtained before a context loss. After a restore this produced three `INVALID_ENUM` warnings. Extensions must be requested again after a restore. Fixed, and re-tested: no messages, and the timer works again after two consecutive restores.
2. **The production build broke because of the prototype.** `npm run build` failed on a TypeScript error (`'gl' is possibly 'null'` inside nested functions). ESLint and the development server did not report it, because only the build checks types strictly. It was fixed by giving the context a non-null type at its declaration, and the build now passes. Lesson: after adding experimental code, run the production build, not only the linter.
3. **Duplicated constants.** The prototype copies private constants from the engine (lights, gains, motion periods). The pixel comparison shows they agree today, but they can drift. A migration must export them from the engine and build the shader uniforms from the same source.
4. **The benchmark method itself triggers a Chrome warning** for Canvas 2D (`getImageData` readbacks). It did not exist in the product and it can slightly bias the Canvas 2D throughput numbers in 4.2 (it may switch the canvas to CPU mode after repeated readbacks). The real-time numbers in 4.1 do not use readbacks and are the primary evidence. The two sets of numbers agree on the conclusion.

## 7. Measured, estimated and unavailable

| Metric | Status |
|---|---|
| FPS, frame-time percentiles, over-budget frames | **Measured** (page timestamps) |
| Throughput per frame | **Measured**, with the readback caveat in 6.4 |
| JavaScript time per frame | **Measured** |
| GPU time per frame | **Measured for WebGL2 only** (timer queries). **Unavailable for Canvas 2D** (no API). |
| Renderer main-thread load, process CPU | **Measured** (Chrome metrics and process CPU time) |
| GPU utilisation | **Measured** with Windows counters for the GPU process, sampled once per second. It is process-wide (it includes the compositor) and the counter's adapter index (`phys0`) was not mapped to a named GPU. |
| GPU utilisation per frame | **Derived** (utilisation divided by frame rate). Order of magnitude only. |
| GPU memory | **Measured** as the GPU process's shared memory (whole process, not per canvas). Dedicated memory is 0 on this iGPU. |
| JavaScript heap | **Measured**, but noisy; only the 60-cycle comparison is meaningful. |
| WebGL particle buffer size | **Calculated** from the uploaded array. |
| Bundle size | **Measured** from the production build: the lab chunk (WebGL prototype, harness, shared sphere code, Canvas 2D renderer) is 24.8 KB minified and 9.8 KB gzip; the production sphere chunk is 18 KB minified and 7.7 KB gzip. The extra cost of shipping both renderers is therefore roughly 7 KB minified, about 2 KB gzip, **an estimate** because the lab chunk also contains the harness. |
| Behaviour at 60 Hz | **Estimated**: WebGL2 would be limited to 60 fps with proportionally lower GPU use. |
| Power use and battery | **Not measured.** |
| Low-end phones, iOS Safari, Android Chrome, Firefox, Edge | **Not tested.** |
| The NVIDIA RTX 3050 | **Not tested.** Headless Chrome used the Intel iGPU. A discrete GPU should do better, but this is untested. |
| A real (non-headless) browser window | **Not tested.** |

## 8. Limitations

- **One machine and one browser.** Everything ran on a single Windows laptop in Chrome 158, headless, on the integrated Intel GPU. Results for phones, other browsers and other GPUs are unknown. The size of the gap on this machine is large enough that the direction is unlikely to change, but the exact numbers will.
- **The Canvas 2D figures depend on this machine's GPU process.** On a machine where Chrome rasterises canvas paths faster, Canvas 2D would score better. No such machine was available.
- **Headless Chrome is not a user's browser.** There is no window, and frame pacing can differ from a visible window.
- **Display-limited results.** At 144 Hz, WebGL2's real-time figures are limits set by the screen, not by the renderer. The throughput figures in 4.2 show the headroom.
- **Development server.** The page was served by `next dev`. The render loops are outside React, so this should not matter for them, but a production-server run was not made, because starting another server was outside what the experiment was allowed to do.
- **Visual equivalence is numeric plus one visual inspection.** The owner has not yet judged it by eye.
- **No migration risk measured.** Maintainability (two renderers and the mirrored shader math) and the 16-active-contexts limit that browsers apply to WebGL (the `/design` page already shows three spheres) were reasoned about, not measured. The 60-cycle test shows contexts are released correctly.

## 9. Recommendation

**Use a hybrid: WebGL2 as the primary renderer, with the existing Canvas 2D path kept as the fallback and for the static image.**

Why not keep Canvas 2D alone: it does not reach 30 fps in any measured case, including the phone tier, and it is limited by the browser's GPU process, so tuning JavaScript will not fix it. The only way to keep it would be to cut the particle count a lot, which loses the approved visual density. The earlier adaptive thinning would show a stuttering animation for several seconds on every load before settling.

Why not WebGL2 alone: a fraction of devices will not have usable WebGL2 or will lose the context; Chrome limits the number of simultaneous contexts; reduced motion needs only one still frame and should not pay for a GPU context; and the Canvas 2D path already exists, is tested and has the correct fallback behaviour. Keeping it costs about 2 KB gzip.

Why not wait: the gap is 5 to 19 times in frame rate (5.0 times at 3,500 particles up to 18.7 times at 16,000 particles and 2x) and 20 to 77 times in main-thread JavaScript per frame (4.7 ms against 0.24 ms, up to 15.4 ms against 0.20 ms) on this machine, with no more memory, no leaks, matching visuals and a working recovery path.

### Proposed migration plan (not started)

Each step would need its own approval.

1. **Prepare the engine.** Export the lighting and motion constants from `sphere-engine.ts` and read them in one place. Define a small renderer interface (`resize`, `render`, `dispose`) that both renderers implement.
2. **Productionise the WebGL2 renderer.** Move the prototype out of `experimental/`, remove the timer queries and benchmark helpers, keep context-loss handling and clean-up, and apply the fallback rules in section 5 (including no rejection of software renderers by name).
3. **Integrate in the component.** Select the renderer once per mount, reuse the existing visibility, reduced-motion, pointer and adaptive-quality logic, and keep the static Canvas 2D frame for reduced motion and as the last resort.
4. **Verify on real targets** before approving: a mid-range Android phone, an iPhone (Safari), Firefox, a visible Chrome window, the NVIDIA GPU, and a 60 Hz display. Measure the same metrics with the scripts in `docs/reviews/webgl2-experiment/`.
5. **Remove the experiment** (`experimental/`, `src/app/lab/`) once the migration is accepted.

### What would change this recommendation

- Real-device tests in step 4 that show WebGL2 on phones is not smoother than Canvas 2D, or that it drains the battery noticeably.
- A requirement to support browsers or devices where the WebGL2 share is large and the fallback path would then become the main path.
- A decision to cut the particle count to a level where Canvas 2D is smooth (about 3,000 or fewer square particles), which would give up the approved look.

## 10. Conclusions in one table

| Question | Answer |
|---|---|
| Is WebGL2 meaningfully faster? | Yes: 5 to 19 times the frame rate, p95 frame time 7 ms against 48 to 167 ms. |
| Is it stable? | Yes: no change over 45 seconds; Canvas 2D oscillates between 9 and 16 fps. |
| Does it look the same? | Very close (correlation 0.99, PSNR 33 to 35 dB), about 4% brighter. To be confirmed by eye. |
| Does it cost more memory or leak? | No measurable difference in GPU memory; no growth over 60 create-and-destroy cycles. |
| Is it robust? | Context loss recovers; resize and pixel ratio 2 work; clean-up releases the context. |
| Does it work without a GPU? | Yes, and it was still 3.2 times faster than Canvas 2D at 16,000 particles. |
| Should we migrate? | Yes, as a hybrid with a Canvas 2D fallback, after testing on real phones and other browsers. |

## 11. How to reproduce

**By eye.** With the development server running, open the lab page with parameters. It runs the chosen renderer for the requested time and prints the result under the sphere.

```
http://localhost:3000/lab/sphere-benchmark?renderer=webgl2&count=16000&size=736&seconds=10
http://localhost:3000/lab/sphere-benchmark?renderer=canvas2d&count=16000&size=736&seconds=10
```

`renderer` is `canvas2d` or `webgl2`, `count` is 3500, 8000 or 16000, `size` is the square size in CSS pixels and `seconds` is the run length.

**With the scripts.** They are in `docs/reviews/webgl2-experiment/`, need Node 22 or later (for the built-in `WebSocket`), Google Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe` and Windows (for the GPU counters). They only read a running server and do not change the project.

- `smoke.mjs`: availability, console messages and the captures used for the pixel comparison; then `compare_visual.py`.
- `bench.mjs <work-dir> <config.json>`: the real-time and throughput benchmark. The config lists the scenarios (`renderer`, `count`, `size`, `dpr`, `seconds`, `syncFrames`), the Chrome arguments (for example `--disable-gpu`) and `allowSoftware`.
- `behaviour.mjs`, `contextloss.mjs`: fallback, leak, context-loss and resize checks.
- `summarise.mjs`: prints the tables from the result files.
- `cdp.mjs`: the shared Chrome DevTools Protocol helper.

## 12. Migration outcome (2026-11-30)

The project owner authorised the hybrid migration recommended in section 9. It was implemented and verified the same day.

### What changed

| Area | Change |
|---|---|
| `sphere-engine.ts` | The lighting and motion constants (`KEY_LIGHT`, `FILL_LIGHT`, `LAYER_GAIN`, `LAYER_RIM`, `TONE_GAIN`, `BREATH_*`, `SCAN_*`, `DRIFT_DISTANCE`) are now exported. The shader reads them, so there is one source of truth (this removes the duplication problem in 6.3). The formulas themselves are still written twice (CPU and shader) and must be kept in step. |
| `sphere-surface.ts` (new) | The `SphereSurface` interface (`setData`, `resize`, `render`, `isLost`, `dispose`) and `createSphereSurface()`, which tries WebGL2 and falls back to Canvas 2D. |
| `sphere-webgl.ts` (new, promoted from the prototype) | WebGL2 surface. Removed: timer queries, benchmark helpers, the software-renderer rejection. Added: `setData()` so a change of particle tier re-uploads the buffer without creating another context; extensions and buffers are rebuilt after a context restore. |
| `sphere-canvas.ts` | Gains `createCanvas2dSurface()`. The Canvas 2D renderer is unchanged. |
| `IntelligenceSphere.tsx` | Creates the canvas in code, so it can swap renderers. Chooses WebGL2 unless reduced motion is on; swaps live when the preference changes; waits 3 seconds for a lost context to return, then switches to Canvas 2D for good; keeps the pause, pointer and adaptive-quality logic. |
| `src/app/lab/` | The benchmark page now drives the same production surfaces. It is a development tool: in a production build the route answers 404 (checked in the generated HTML). |
| `experimental/` | Deleted. |

### Differences from the plan in section 9

- The software-renderer rule follows the evidence of section 4.10: WebGL2 is **not** rejected by name. The frame-time monitor decides.
- GPU timer queries were dropped from the product code, so the benchmark scripts no longer report GPU milliseconds per frame. The numbers in sections 4.3 and 7 were measured with the prototype and remain valid for the renderer.
- Step 4 of the plan (real-device verification) is **only partly done**: see below.

### Verification, with the production component on `/design` (Chrome 158, headless)

| Check | Result |
|---|---|
| Renderer chosen, default GPU | WebGL2 on the Intel UHD at every size. |
| Frame rate, default GPU (real time, `requestAnimationFrame`) | 736 px at 1x: 143.7 fps (p95 7.1 ms). 736 px at 2x: 143.6 fps. 707 px (768 px wide viewport): 144.0 fps. 358 px (390 px wide, touch emulation, 3,500 particles): 139.4 fps (p95 8.8 ms). |
| Frame rate, Chrome with `--disable-gpu` (Windows software renderer) | WebGL2 kept: 52.5, 48.2, 47.5 and 38.3 fps at the same four sizes, with the adaptive thinning drawing 16,000, 8,800, 8,800 and 2,625 particles. For comparison, Canvas 2D on this machine reached 14.9 fps. |
| WebGL2 unavailable (blocked) | Canvas 2D, with reason "WebGL2 is not available", still animating with adaptive thinning (13.6 fps on the GPU machine, 14.9 fps without GPU). |
| Reduced motion at load | Canvas 2D, one still image, no loop, 0 frames after 2 seconds; no WebGL context created. |
| Reduced motion toggled while running | Switches to the Canvas 2D still image, frozen; back to WebGL2 and animating when turned off. Same without a GPU. |
| Pause off screen and with the tab hidden | Both pause (frame counter frozen) and resume. Same without a GPU. |
| Context lost and restored | Recovered; frames keep advancing on WebGL2. |
| Context lost for good | After the 3-second grace period it switches to Canvas 2D and keeps animating (adaptive thinning applied). |
| Pointer tracking | 3 listeners with a mouse (one per sphere on the page), **0** with touch emulation. |
| Layout | No horizontal overflow at 1440, 768 and 390 px wide. The canvas fills its container (707 px and 358 px measured). |
| Visual equivalence after the migration | Unchanged from 4.8: PSNR 32.9 to 35.5 dB, luminance correlation 0.991 to 0.993 against Canvas 2D at all three tiers, static and animated. |
| Real canvas content | Captured in the same frame as the render at two moments 12 seconds apart (desktop and phone): the image is not blank and the sphere has turned between the two. |
| Console | No errors or warnings in any of the runs above. |
| Static checks | `npm run lint` passes. `npm run build` passes (TypeScript included). |

### Not verified

- Real phones (iOS Safari, Android Chrome), Firefox, a visible (non-headless) browser window, the discrete NVIDIA GPU, a 60 Hz display, battery use. The touch and phone-width checks above are emulations in headless Chrome.
- The shader and the CPU formulas are kept in step by hand. There is no automatic test for it yet; the pixel comparison of section 4.8 is the check, and should be turned into an automated browser test in the quality milestone (Milestone 9 of the roadmap).
