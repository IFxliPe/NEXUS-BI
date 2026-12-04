"use client";

import { useEffect } from "react";

/**
 * Page-wide scroll motion, without a library.
 * - Writes `--scroll` (0 to 1, first screen of scrolling) on <html>, for CSS parallax.
 * - Reveals every `[data-reveal]` element once, when it enters the viewport.
 * Does nothing with reduced motion: content stays visible and still.
 */
export function ScrollMotion() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) return;

    const root = document.documentElement;
    root.classList.add("motion-ready");

    let frame = 0;
    const update = () => {
      frame = 0;
      const progress = Math.min(Math.max(window.scrollY / window.innerHeight, 0), 1);
      root.style.setProperty("--scroll", progress.toFixed(3));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" },
    );
    document.querySelectorAll("[data-reveal]").forEach((el) => observer.observe(el));

    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      root.classList.remove("motion-ready");
      root.style.removeProperty("--scroll");
    };
  }, []);

  return null;
}
