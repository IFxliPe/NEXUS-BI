import Link from "next/link";
import { Fragment, type CSSProperties } from "react";
import { IntelligenceSphere } from "@/components/visualization/IntelligenceSphere";
import { PlannedCards } from "./PlannedCards";

const HEADLINE = ["Turn", "business", "data", "into", "decisions."];

// `--i` is the position in the entrance sequence. CSS turns it into a delay.
const step = (index: number): CSSProperties =>
  ({ "--i": index }) as CSSProperties;

/**
 * Home page hero. Text on the left, the Intelligence Sphere with its time ring
 * and the three Planned cards on the right. Below the large breakpoint the
 * sphere comes first and only one card is shown (see globals.css).
 */
export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="hero relative isolate">
      <div className="mx-auto grid w-full max-w-wide items-center gap-y-5 px-gutter pt-4 pb-20 lg:min-h-[calc(100svh-5rem)] lg:grid-cols-12 lg:gap-x-8 lg:py-12">
        <div className="hero-copy relative z-10 lg:order-1 lg:col-span-5">
          <h1 id="hero-title" className="font-display text-hero">
            {HEADLINE.map((word, index) => (
              <Fragment key={word}>
                <span className="hero-rise inline-block" style={step(index)}>
                  {word}
                </span>
                {index < HEADLINE.length - 1 ? " " : null}
              </Fragment>
            ))}
          </h1>

          <p
            className="hero-rise mt-6 max-w-measure text-bone-soft lg:mt-8"
            style={step(5)}
          >
            Bring scattered business data into focus. Understand performance,
            uncover patterns, and make clearer decisions.
          </p>

          <div
            className="hero-rise mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 lg:mt-10"
            style={step(6)}
          >
            <Link href="/upload" className="btn-primary">
              Upload a CSV
            </Link>
            <a href="#capabilities" className="link-quiet">
              See what&apos;s planned
            </a>
          </div>
        </div>

        {/* Decoration: hidden from screen readers except the cards' text. */}
        <div className="hero-stage -order-1 lg:order-2 lg:col-span-7">
          <div className="hero-fade" aria-hidden="true">
            <IntelligenceSphere />
          </div>
          <PlannedCards />
        </div>
      </div>
    </section>
  );
}
