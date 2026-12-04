"use client";

import { useEffect, useRef } from "react";
import {
  DEFAULT_SPHERE_VIEW,
  createSphereData,
  qualityForSize,
  type SphereData,
  type SphereQuality,
  type SphereView,
} from "./sphere-engine";
import { createSphereSurface, type SphereSurface } from "./sphere-surface";

// ---- Motion settings. All slow; the static pose is where it starts. ----
const TAU = Math.PI * 2;
const ROTATION_PERIOD_S = 120; // one full turn around the vertical axis
const NOD_AMPLITUDE = 0.05; // radians the sphere tilts up and down
const NOD_PERIOD_S = 45;
const POINTER_YAW = 0.55; // radians of turn the pointer can add (about 31 degrees)
const POINTER_PITCH = 0.32;
const POINTER_FOLLOW_MS = 380; // how smoothly the sphere follows the pointer
const HOVER_ZOOM = 0.45; // camera moves this much closer while the pointer is over the sphere
const PRESS_ZOOM = 0.45; // and this much more while it is pressed
const ZOOM_FOLLOW_MS = 260;
const DRAG_SPEED = 0.0075; // radians of turn per dragged pixel
const DRAG_FRICTION_MS = 700; // how long a flick keeps spinning
const SCROLL_YAW = 1.6; // extra radians of turn over one screen of scrolling
const SCROLL_ZOOM = 0.7; // camera moves this much closer over one screen of scrolling

// ---- Adaptive quality: if frames are slow, draw an even share of the particles.
// If even the lightest step is too slow, the sphere stops and stays static:
// a still sphere is better than a stuttering one.
const FRACTION_STEPS = [1, 0.75, 0.55, 0.4];
const SLOW_FRAME_MS = 21; // slower than about 48 frames per second
const VERY_SLOW_FRAME_MS = 40; // slower than 25 frames per second
const SETTLE_FRAMES = 90; // frames to wait after any change before judging speed
const FAST_SETTLE_FRAMES = 20; // shorter wait when frames are very slow

// A lost WebGL context is usually restored within moments. If it is not back
// after this long, switch to Canvas 2D for good.
const CONTEXT_RESTORE_GRACE_MS = 3000;

// Generating the particles takes a moment, so each quality is built once per
// page load and shared by every sphere on the page.
const dataCache = new Map<SphereQuality, SphereData>();

function dataFor(quality: SphereQuality): SphereData {
  let data = dataCache.get(quality);
  if (!data) {
    data = createSphereData(quality);
    dataCache.set(quality, data);
  }
  return data;
}

// Numbers that development tools can read to measure performance. Only exists
// in development; it is removed from production builds.
type SphereStats = {
  size: number;
  dpr: number;
  quality: SphereQuality;
  renderer: string;
  fallbackReason: string | null;
  particlesDrawn: number;
  fractionStep: number;
  frames: number;
  frameIntervalMs: number;
  workMs: number;
  running: boolean;
  reducedMotion: boolean;
  degradedToStatic: boolean;
  contextLossFallbacks: number;
};

type IntelligenceSphereProps = {
  className?: string;
  /**
   * Text alternative. Leave it out when the sphere is decoration (it is then
   * hidden from screen readers).
   */
  label?: string;
};

/**
 * The Intelligence Sphere on a square canvas that fills its container.
 *
 * - Renderer: WebGL2 when available, otherwise Canvas 2D. With reduced motion
 *   it uses Canvas 2D from the start (no GPU context for one still image).
 * - It turns slowly and breathes, using one requestAnimationFrame loop. There is
 *   no React state, so it never re-renders.
 * - The loop runs only while the sphere is on screen, the tab is visible, and
 *   the user has not asked for reduced motion.
 * - With reduced motion it shows the approved static sphere and nothing moves.
 * - The pointer turns it, hovering zooms in, dragging spins it with inertia, and
 *   scrolling the page turns and zooms it.
 * - If WebGL loses its context and it does not come back, it falls back to
 *   Canvas 2D. If frames are slow, it draws fewer particles, and in the worst
 *   case it stops on the static sphere.
 */
export function IntelligenceSphere({ className = "", label }: IntelligenceSphereProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const host: HTMLDivElement = wrapper;

    const view: SphereView = { ...DEFAULT_SPHERE_VIEW };
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");

    let surface: SphereSurface | null = null;
    let webglUnusable = false; // set once WebGL failed or was given up on
    let fallbackReason: string | null = null;

    let size = 0;
    let dpr = 1;
    let data: SphereData | null = null;
    let quality: SphereQuality = "low";

    let inView = false;
    let running = false;
    let rafId = 0;
    let lastTime = 0;
    let simTime = 0; // seconds of animation; stops while paused
    let lostSince = 0;

    let listeningToPointer = false;
    let targetX = 0;
    let targetY = 0;
    let pointerX = 0;
    let pointerY = 0;

    // Drag to turn. The sphere keeps spinning after a flick, then slows down.
    let dragging = false;
    let dragYaw = 0;
    let dragPitch = 0;
    let spin = 0; // radians per second left over from the last drag
    let lastDragX = 0;
    let lastDragY = 0;
    let lastDragTime = 0;
    let over = false;
    let zoom = 0; // eased 0..1, hover and press
    let scrollEase = 0;

    let fractionStep = 0;
    let framesSinceChange = 0;
    let intervalAverage = 16.7;
    let tooSlow = false; // set once this device cannot animate smoothly

    const stats: SphereStats = {
      size: 0,
      dpr: 1,
      quality: "low",
      renderer: "none",
      fallbackReason: null,
      particlesDrawn: 0,
      fractionStep: 0,
      frames: 0,
      frameIntervalMs: 0,
      workMs: 0,
      running: false,
      reducedMotion: false,
      degradedToStatic: false,
      contextLossFallbacks: 0,
    };
    if (process.env.NODE_ENV !== "production") {
      const holder = window as unknown as { __sphereStats?: SphereStats[] };
      (holder.__sphereStats ??= []).push(stats);
    }

    // Measures the container and picks the particle count for its size.
    function measure(): boolean {
      const width = Math.round(host.getBoundingClientRect().width);
      if (width <= 0) return false;
      // Sharp on high-density screens, capped at 2 to limit the work.
      size = width;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const wanted = qualityForSize(size);
      if (data === null || wanted !== quality) {
        quality = wanted;
        data = dataFor(wanted);
      }
      return true;
    }

    // Puts a new surface in the page, replacing the old one without a flash.
    function mountSurface(preferWebgl: boolean): void {
      if (!data) return;
      const choice = createSphereSurface(data, preferWebgl);
      const next = choice.surface;
      next.canvas.className = "absolute inset-0 h-full w-full";
      next.resize(size, dpr);

      const previous = surface;
      if (previous) host.replaceChild(next.canvas, previous.canvas);
      else host.appendChild(next.canvas);
      previous?.dispose();

      surface = next;
      if (preferWebgl && next.kind === "canvas2d") webglUnusable = true;
      fallbackReason =
        choice.fallbackReason ??
        (preferWebgl
          ? null
          : reduceQuery.matches
            ? "reduced motion"
            : "WebGL given up after an earlier failure");
      stats.renderer = next.description;
      stats.fallbackReason = fallbackReason;
    }

    // Sizes the surface to the container. Creates it on first use.
    function layout(): boolean {
      const before = { size, dpr, quality };
      if (!measure()) return false;
      if (surface === null) {
        mountSurface(!reduceQuery.matches && !webglUnusable);
      } else {
        if (quality !== before.quality && data) surface.setData(data);
        if (size !== before.size || dpr !== before.dpr) surface.resize(size, dpr);
      }
      return surface !== null;
    }

    function updateStats() {
      stats.size = size;
      stats.dpr = dpr;
      stats.quality = quality;
    }

    // The approved static sphere: base pose, every particle, no motion.
    function drawStatic() {
      if (!layout() || !surface) return;
      surface.render({ view: DEFAULT_SPHERE_VIEW, time: 0, animated: false, fraction: 1 });
      updateStats();
    }

    function drawAnimated(time: number) {
      if (!surface) return;
      view.yaw =
        DEFAULT_SPHERE_VIEW.yaw +
        (TAU * time) / ROTATION_PERIOD_S +
        POINTER_YAW * pointerX +
        dragYaw +
        SCROLL_YAW * scrollEase;
      view.pitch =
        DEFAULT_SPHERE_VIEW.pitch +
        NOD_AMPLITUDE * Math.sin((TAU * time) / NOD_PERIOD_S) -
        POINTER_PITCH * pointerY +
        dragPitch;
      view.cameraDistance =
        DEFAULT_SPHERE_VIEW.cameraDistance - HOVER_ZOOM * zoom - SCROLL_ZOOM * scrollEase;
      surface.render({ view, time, animated: true, fraction: FRACTION_STEPS[fractionStep] });
    }

    // The single animation loop.
    function frame(now: number) {
      rafId = 0;
      if (!running) return;

      const elapsed = lastTime ? now - lastTime : 16.7;
      lastTime = now;
      simTime += Math.min(elapsed, 50) / 1000;

      // Ease toward the pointer.
      const follow = 1 - Math.exp(-elapsed / POINTER_FOLLOW_MS);
      pointerX += (targetX - pointerX) * follow;
      pointerY += (targetY - pointerY) * follow;

      // Hover and press zoom, scroll progress, and the spin left by a flick.
      const zoomTarget = dragging ? 1 + PRESS_ZOOM / HOVER_ZOOM : over ? 1 : 0;
      zoom += (zoomTarget - zoom) * (1 - Math.exp(-elapsed / ZOOM_FOLLOW_MS));
      const scrollTarget = Math.min(Math.max(window.scrollY / window.innerHeight, 0), 1);
      scrollEase += (scrollTarget - scrollEase) * (1 - Math.exp(-elapsed / 220));
      if (!dragging && Math.abs(spin) > 0.0005) {
        dragYaw += spin * (Math.min(elapsed, 50) / 1000);
        spin *= Math.exp(-elapsed / DRAG_FRICTION_MS);
      }
      // The pitch from dragging eases back so the sphere never stays upside down.
      if (!dragging) dragPitch *= Math.exp(-elapsed / 1800);

      if (layout() && surface) {
        // A lost WebGL context: wait for the browser to restore it, then give up.
        if (surface.isLost()) {
          lostSince = lostSince || now;
          if (now - lostSince > CONTEXT_RESTORE_GRACE_MS) {
            webglUnusable = true;
            stats.contextLossFallbacks++;
            mountSurface(false);
            lostSince = 0;
            framesSinceChange = 0;
            intervalAverage = 16.7;
          }
          rafId = requestAnimationFrame(frame);
          return;
        }
        lostSince = 0;

        const started = performance.now();
        drawAnimated(simTime);
        const work = performance.now() - started;

        // Adaptive quality: judge speed from the time between frames.
        intervalAverage += (Math.min(elapsed, 250) - intervalAverage) * 0.1;
        framesSinceChange++;
        const settle = intervalAverage > VERY_SLOW_FRAME_MS ? FAST_SETTLE_FRAMES : SETTLE_FRAMES;
        if (framesSinceChange > settle && intervalAverage > SLOW_FRAME_MS) {
          if (fractionStep < FRACTION_STEPS.length - 1) {
            fractionStep++;
            framesSinceChange = 0;
            intervalAverage = SLOW_FRAME_MS; // measure the new step afresh
          } else {
            // Still too slow with the fewest particles: stop and stay static.
            tooSlow = true;
            stats.degradedToStatic = true;
            stop();
            drawStatic();
            return;
          }
        }

        updateStats();
        stats.particlesDrawn = Math.round(((data?.count ?? 0) * FRACTION_STEPS[fractionStep]));
        stats.fractionStep = fractionStep;
        stats.frames++;
        stats.frameIntervalMs = intervalAverage;
        stats.workMs += (work - stats.workMs) * 0.1;
      }

      rafId = requestAnimationFrame(frame);
    }

    function start() {
      if (running) return;
      running = true;
      lastTime = 0; // do not count the time spent paused
      framesSinceChange = 0;
      stats.running = true;
      rafId = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      stats.running = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    }

    // Runs only when everything allows it: motion wanted, on screen, tab visible.
    function sync() {
      const motionAllowed = !reduceQuery.matches;
      stats.reducedMotion = !motionAllowed;
      if (motionAllowed && inView && !document.hidden && !tooSlow) start();
      else stop();
    }

    function onPointerMove(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      targetX = (event.clientX / window.innerWidth) * 2 - 1;
      targetY = (event.clientY / window.innerHeight) * 2 - 1;
    }

    // Pointer influence: a real mouse only, and never with reduced motion.
    function syncPointer() {
      const wanted = pointerQuery.matches && !reduceQuery.matches;
      if (wanted && !listeningToPointer) {
        window.addEventListener("pointermove", onPointerMove, { passive: true });
        listeningToPointer = true;
      } else if (!wanted && listeningToPointer) {
        window.removeEventListener("pointermove", onPointerMove);
        listeningToPointer = false;
        targetX = 0;
        targetY = 0;
        pointerX = 0;
        pointerY = 0;
      }
    }

    function onDragStart(event: PointerEvent) {
      if (reduceQuery.matches || (event.pointerType === "mouse" && event.button !== 0)) return;
      dragging = true;
      spin = 0;
      lastDragX = event.clientX;
      lastDragY = event.clientY;
      lastDragTime = event.timeStamp;
      host.setPointerCapture(event.pointerId);
    }

    function onDragMove(event: PointerEvent) {
      if (!dragging) return;
      const dx = event.clientX - lastDragX;
      const dy = event.clientY - lastDragY;
      const dt = Math.max(event.timeStamp - lastDragTime, 1) / 1000;
      dragYaw += dx * DRAG_SPEED;
      dragPitch = Math.max(-0.9, Math.min(0.9, dragPitch + dy * DRAG_SPEED));
      spin = Math.max(-6, Math.min(6, (dx * DRAG_SPEED) / dt));
      lastDragX = event.clientX;
      lastDragY = event.clientY;
      lastDragTime = event.timeStamp;
    }

    function onDragEnd(event: PointerEvent) {
      if (!dragging) return;
      dragging = false;
      // A pause before release means no flick.
      if (event.timeStamp - lastDragTime > 90) spin = 0;
    }

    function onEnter(event: PointerEvent) {
      if (event.pointerType === "mouse") over = true;
    }
    function onLeave() {
      over = false;
    }

    host.addEventListener("pointerdown", onDragStart);
    host.addEventListener("pointermove", onDragMove);
    host.addEventListener("pointerup", onDragEnd);
    host.addEventListener("pointercancel", onDragEnd);
    host.addEventListener("pointerenter", onEnter);
    host.addEventListener("pointerleave", onLeave);

    function onMotionPreferenceChange() {
      syncPointer();
      // Reduced motion: Canvas 2D, one still image. Otherwise WebGL2 if usable.
      if (surface && measure()) {
        mountSurface(!reduceQuery.matches && !webglUnusable);
        drawStatic();
      }
      sync();
    }

    // Redraw when the container is resized. While the loop runs, its next frame
    // already does this; otherwise draw the static sphere again.
    let resizeFrame = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeFrame) return;
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        if (!running) drawStatic();
      });
    });
    resizeObserver.observe(host);

    // Stop drawing while the sphere is scrolled out of view.
    const intersectionObserver = new IntersectionObserver((entries) => {
      inView = entries[entries.length - 1].isIntersecting;
      sync();
    });
    intersectionObserver.observe(host);

    const onVisibilityChange = () => sync();
    document.addEventListener("visibilitychange", onVisibilityChange);
    reduceQuery.addEventListener("change", onMotionPreferenceChange);
    pointerQuery.addEventListener("change", onMotionPreferenceChange);

    // First paint: the approved static sphere. The loop takes over if allowed.
    drawStatic();
    syncPointer();
    sync();

    return () => {
      stop();
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      reduceQuery.removeEventListener("change", onMotionPreferenceChange);
      pointerQuery.removeEventListener("change", onMotionPreferenceChange);
      if (listeningToPointer) window.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerdown", onDragStart);
      host.removeEventListener("pointermove", onDragMove);
      host.removeEventListener("pointerup", onDragEnd);
      host.removeEventListener("pointercancel", onDragEnd);
      host.removeEventListener("pointerenter", onEnter);
      host.removeEventListener("pointerleave", onLeave);
      if (surface) {
        surface.canvas.remove();
        surface.dispose();
        surface = null;
      }
      if (process.env.NODE_ENV !== "production") {
        const holder = window as unknown as { __sphereStats?: SphereStats[] };
        holder.__sphereStats = holder.__sphereStats?.filter((entry) => entry !== stats);
      }
    };
  }, []);

  return (
    <div
      ref={wrapperRef}
      className={`relative aspect-square w-full cursor-grab touch-pan-y active:cursor-grabbing ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
