// The five planned capabilities, on a light ("paper") section. Target of the
// hero's call to action. They are numbered because they are the product's
// workflow, in order: each step needs the one before it.

import type { CSSProperties } from "react";

const CAPABILITIES = [
  {
    name: "Data upload and validation",
    description:
      "Upload a sales CSV file. NEXUS BI checks its structure and contents and tells you exactly what to fix.",
  },
  {
    name: "Business performance",
    description:
      "Revenue, costs, gross profit and gross margin, calculated by deterministic code with documented formulas.",
  },
  {
    name: "Interactive dashboards",
    description:
      "Explore results by period and category, with filters that recalculate every figure.",
  },
  {
    name: "Explainable insights",
    description:
      "Findings that show their evidence: the figures, the comparison and the limits behind each one.",
  },
  {
    name: "Report export",
    description: "Download a summary of the analysis you filtered, ready to share.",
  },
];

export function Capabilities() {
  return (
    <section
      id="capabilities"
      aria-labelledby="capabilities-title"
      className="surface-light scroll-mt-4"
    >
      <div className="mx-auto grid w-full max-w-wide gap-y-10 px-gutter py-section lg:grid-cols-12 lg:gap-x-8">
        <div className="lg:col-span-4" data-reveal>
          <h2 id="capabilities-title" className="font-display text-heading">
            Planned capabilities
          </h2>
          <p className="mt-6 max-w-measure text-ink-soft">
            NEXUS BI is in early development. This is the workflow it is being
            built around, in order. None of it is available yet.
          </p>
        </div>

        <ol className="border-t border-paper-line lg:col-span-8">
          {CAPABILITIES.map((capability, index) => (
            <li
              key={capability.name}
              data-reveal
              style={{ "--i": index } as CSSProperties}
              className="grid grid-cols-[2.5rem_1fr] gap-x-4 border-b border-paper-line py-6 sm:grid-cols-[3rem_1fr_auto] sm:gap-x-6 sm:py-8"
            >
              <span
                className="font-display text-xl text-ink-mute tabular-nums"
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <div>
                <h3 className="font-display text-xl font-semibold sm:text-2xl">
                  {capability.name}
                </h3>
                <p className="mt-2 max-w-measure text-ink-soft">
                  {capability.description}
                </p>
              </div>
              <div className="col-start-2 mt-4 sm:col-start-auto sm:mt-1">
                <span className="badge-planned">Planned</span>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
