import { Fragment, type CSSProperties } from "react";

const HEADLINE = ["Turn", "business", "data", "into", "decisions."];

// `--i` is the position in the entrance sequence. CSS turns it into a delay.
const step = (index: number): CSSProperties =>
  ({ "--i": index }) as CSSProperties;

export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="mx-auto flex min-h-[calc(100svh-5rem)] w-full max-w-wide flex-col justify-center px-gutter py-16"
    >
      <h1 id="hero-title" className="font-display max-w-4xl text-display">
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
        className="hero-rise mt-8 max-w-measure text-bone-soft"
        style={step(5)}
      >
        Bring scattered business data into focus. Understand performance,
        uncover patterns, and make clearer decisions.
      </p>

      {/* The #capabilities section is built in a later phase. */}
      <div className="hero-rise mt-10" style={step(6)}>
        <a href="#capabilities" className="btn-primary">
          See what&apos;s planned
        </a>
      </div>
    </section>
  );
}
