"use client";

import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import {
  INFLUENCE_RADIUS_PX,
  MAX_DISPLACEMENT_PX,
  VIEWBOX,
  displacePoints,
  pathFromPoints,
  type Strand,
  type StrandTier,
  type StrandTone,
} from "./strands";

// Full class names, written out, so Tailwind can find them in the source.
const toneClass: Record<StrandTone, string> = {
  "warm-grey": "stroke-warm-grey",
  sand: "stroke-sand",
  cobalt: "stroke-cobalt",
  ice: "stroke-ice",
};

// Tablet shows tiers 1-2 (48 strands), desktop shows all three (72).
const tierClass: Record<StrandTier, string> = {
  1: "",
  2: "hidden sm:inline",
  3: "hidden lg:inline",
};

// Smoothing time of the pointer follow, in milliseconds.
const FOLLOW_MS = 110;

export function FlowBackdrop({ strands }: { strands: Strand[] }) {
  const svgRef = useRef<SVGSVGElement>(null);

  // The path text is computed from the points, so the server HTML and the
  // first client render are identical (no hydration mismatch).
  const paths = useMemo(
    () => strands.map((strand) => ({ strand, d: pathFromPoints(strand.points) })),
    [strands],
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const elements = Array.from(
      svg.querySelectorAll<SVGPathElement>("path[data-strand]"),
    );
    const baseD = paths.map((item) => item.d);
    const scratch = new Array<number>(strands[0].points.length).fill(0);
    const bounds = strands.map((strand) => {
      let minY = Infinity;
      let maxY = -Infinity;
      for (let k = 1; k < strand.points.length; k += 2) {
        minY = Math.min(minY, strand.points[k]);
        maxY = Math.max(maxY, strand.points[k]);
      }
      return { minY, maxY };
    });
    const active = new Array<boolean>(strands.length).fill(false);

    const pointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    let listening = false;
    let rafId = 0;
    let lastTime = 0;
    let hasCursor = false;

    let width = 0;
    let height = 0;
    let scale = 1;
    let maxTier: StrandTier = 1;

    // Pointer in viewBox units: target, smoothed, and a 0-1 strength.
    let targetX = 0;
    let targetY = 0;
    let cursorX = 0;
    let cursorY = 0;
    let targetInfluence = 0;
    let influence = 0;

    function measure() {
      width = window.innerWidth;
      height = window.innerHeight;
      // The SVG uses "slice", so it scales to cover the screen.
      scale = Math.max(width / VIEWBOX.width, height / VIEWBOX.height);
      maxTier = width >= 1024 ? 3 : width >= 640 ? 2 : 1;
    }

    function resetStrand(index: number) {
      elements[index].setAttribute("d", baseD[index]);
      active[index] = false;
    }

    function apply() {
      const radius = INFLUENCE_RADIUS_PX / scale;
      const maxShift = MAX_DISPLACEMENT_PX / scale;

      for (let i = 0; i < strands.length; i++) {
        if (strands[i].tier > maxTier) continue;

        // Skip strands that are too far from the cursor to be affected.
        const near =
          influence > 0.003 &&
          cursorY > bounds[i].minY - radius &&
          cursorY < bounds[i].maxY + radius;

        if (!near) {
          if (active[i]) resetStrand(i);
          continue;
        }

        const moved = displacePoints(
          strands[i].points,
          scratch,
          cursorX,
          cursorY,
          radius,
          maxShift,
          strands[i].depth,
          influence,
        );

        if (moved) {
          elements[i].setAttribute("d", pathFromPoints(scratch));
          active[i] = true;
        } else if (active[i]) {
          resetStrand(i);
        }
      }
    }

    // The only animation loop. It runs while something is still moving and
    // stops by itself when everything has settled.
    function tick(now: number) {
      rafId = 0;
      const elapsed = lastTime ? Math.min(now - lastTime, 64) : 16;
      lastTime = now;
      const follow = 1 - Math.exp(-elapsed / FOLLOW_MS);

      cursorX += (targetX - cursorX) * follow;
      cursorY += (targetY - cursorY) * follow;
      influence += (targetInfluence - influence) * follow;

      const settled =
        Math.abs(targetX - cursorX) < 0.05 &&
        Math.abs(targetY - cursorY) < 0.05 &&
        Math.abs(targetInfluence - influence) < 0.003;

      if (settled) {
        cursorX = targetX;
        cursorY = targetY;
        influence = targetInfluence;
      }

      apply();

      if (settled) {
        lastTime = 0;
      } else {
        rafId = requestAnimationFrame(tick);
      }
    }

    function start() {
      if (!rafId) rafId = requestAnimationFrame(tick);
    }

    function onPointerMove(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      targetX = (event.clientX - width / 2) / scale + VIEWBOX.width / 2;
      targetY = (event.clientY - height / 2) / scale + VIEWBOX.height / 2;
      targetInfluence = 1;
      if (!hasCursor) {
        hasCursor = true;
        cursorX = targetX;
        cursorY = targetY;
      }
      start();
    }

    function onPointerLeave() {
      targetInfluence = 0;
      start();
    }

    function onResize() {
      measure();
    }

    function enable() {
      if (listening) return;
      listening = true;
      measure();
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("resize", onResize, { passive: true });
      window.addEventListener("blur", onPointerLeave);
      document.documentElement.addEventListener("pointerleave", onPointerLeave);
    }

    function disable() {
      if (!listening) return;
      listening = false;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("blur", onPointerLeave);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      lastTime = 0;
      hasCursor = false;
      targetInfluence = 0;
      influence = 0;
      for (let i = 0; i < strands.length; i++) {
        if (active[i]) resetStrand(i);
      }
    }

    // Pointer tracking only for a real mouse, and never with reduced motion.
    function sync() {
      if (pointerQuery.matches && !reduceQuery.matches) enable();
      else disable();
    }

    sync();
    pointerQuery.addEventListener("change", sync);
    reduceQuery.addEventListener("change", sync);

    return () => {
      pointerQuery.removeEventListener("change", sync);
      reduceQuery.removeEventListener("change", sync);
      disable();
    };
  }, [paths, strands]);

  return (
    <div
      aria-hidden="true"
      className="flow-mask pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <svg
        ref={svgRef}
        className="h-full w-full"
        viewBox={`0 0 ${VIEWBOX.width} ${VIEWBOX.height}`}
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        {paths.map(({ strand, d }) => (
          <path
            key={strand.id}
            data-strand={strand.id}
            d={d}
            fill="none"
            strokeLinecap="round"
            strokeWidth={strand.width}
            vectorEffect="non-scaling-stroke"
            className={`strand ${toneClass[strand.tone]} ${tierClass[strand.tier]}`}
            style={
              {
                "--o": strand.opacity,
                "--delay": `${strand.delay}ms`,
              } as CSSProperties
            }
          />
        ))}
      </svg>
    </div>
  );
}
