import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { IntelligenceSphere } from "@/components/visualization/IntelligenceSphere";
import {
  PARTICLE_COUNTS,
  SPHERE_PALETTE,
  TONE_SHARE,
  createSphereData,
  describeSphere,
} from "@/components/visualization/sphere-engine";

// Internal reference page for the approved Phase 1 design foundation.
// It is not part of the public landing page.
export const metadata: Metadata = {
  title: "Design foundation · NEXUS BI",
  robots: { index: false, follow: false },
};

type Swatch = { name: string; hex: string; role: string };

// Contrast ratios below are calculated with the WCAG formula against the
// background named in each role.
const swatches: Swatch[] = [
  { name: "Graphite", hex: "#0B0D12", role: "Page background" },
  { name: "Graphite raised", hex: "#11141B", role: "Rare raised surface" },
  { name: "Line", hex: "#232834", role: "Dividers and fine borders" },
  { name: "Bone", hex: "#ECE8DF", role: "Headlines and body text, 15.9:1" },
  { name: "Bone soft", hex: "#B9B7AE", role: "Secondary text, 9.7:1" },
  { name: "Bone muted", hex: "#8E8D86", role: "Notes and status, 5.8:1" },
  { name: "Sand", hex: "#C9B38A", role: "Raw data, graphics only, 9.5:1" },
  { name: "Warm grey", hex: "#6F6B63", role: "Background graphics, decorative only, 3.7:1" },
  { name: "Cobalt", hex: "#2F5BFF", role: "Graphics only on dark, 3.8:1" },
  { name: "Ice", hex: "#9FE8FF", role: "Focus ring, hover and highlights on dark, 14.3:1" },
];

const accentSwatches: Swatch[] = [
  { name: "Violet", hex: "#8B6CFF", role: "Sphere accent, graphics only on dark, 5.3:1" },
  { name: "Gold", hex: "#E6B85C", role: "Warm rim light on the sphere, graphics only on dark, 10.5:1" },
];

// Approximate target share of each colour in the sphere (static design intent).
const sphereShare = [
  { name: "Ice", hex: "#9FE8FF", percent: 38 },
  { name: "Cobalt", hex: "#2F5BFF", percent: 27 },
  { name: "Violet", hex: "#8B6CFF", percent: 14 },
  { name: "Bone", hex: "#ECE8DF", percent: 13 },
  { name: "Gold", hex: "#E6B85C", percent: 8 },
];

const lightSwatches: Swatch[] = [
  { name: "Paper", hex: "#ECE8DF", role: "Light section background (same value as bone)" },
  { name: "Paper raised", hex: "#F5F2EB", role: "Raised panel on paper" },
  { name: "Paper line", hex: "#D6D1C6", role: "Dividers on paper, decorative, 1.25:1" },
  { name: "Ink", hex: "#0B0D12", role: "Headlines and body on paper, 15.9:1 (17.4:1 on raised)" },
  { name: "Ink soft", hex: "#45464D", role: "Secondary text on paper, 7.7:1 (8.4:1 on raised)" },
  { name: "Ink muted", hex: "#5E5C56", role: "Notes on paper, 5.5:1 (6.0:1 on raised)" },
  { name: "Cobalt deep", hex: "#1F3FD6", role: "Links and focus ring on paper, 6.3:1 (6.9:1 on raised)" },
];

const spacingScale = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192];

const wdth = (value: number): CSSProperties => ({
  fontVariationSettings: `"wdth" ${value}`,
});

export default function DesignFoundation() {
  // Measured from the real particle data (the same engine the canvas uses).
  const sphereStats = describeSphere(createSphereData("high"));

  return (
    <>
      <SiteHeader />

      <main id="main" className="flex-1">
        <section
          aria-labelledby="foundation-title"
          className="mx-auto w-full max-w-wide px-gutter pt-24"
        >
          <h1 id="foundation-title" className="font-display text-display">
            Design foundation
          </h1>
          <p className="mt-6 max-w-measure text-bone-soft">
            A reference page for colours, type, spacing and focus. It is not
            part of the landing page.
          </p>
          <div className="flow-ramp mt-12" role="presentation" />
          <p className="mt-3 text-small text-bone-mute">
            From raw data (warm grey and sand) to refined data (cobalt and ice).
          </p>
        </section>

        {/* Typography */}
        <section
          aria-labelledby="type-title"
          className="mx-auto w-full max-w-wide px-gutter pt-24"
        >
          <h2 id="type-title" className="font-display text-heading">
            Typography
          </h2>
          <div className="mt-10 border-t border-line pt-8">
            <p className="text-small text-bone-mute">
              Anybody, width axis from 62 to 125. Raw, Structured, Decided.
            </p>
            <p className="font-display mt-4 flex flex-wrap items-baseline gap-x-8 text-heading">
              <span style={wdth(62)}>Raw.</span>
              <span style={wdth(100)}>Structured.</span>
              <span style={wdth(125)}>Decided.</span>
            </p>
          </div>
          <div className="mt-10 grid gap-10 border-t border-line pt-8 md:grid-cols-2">
            <div>
              <p className="text-small text-bone-mute">
                Anybody weights 600, 700 and 800
              </p>
              <p className="font-display mt-3 text-2xl">
                <span className="font-semibold">Semibold </span>
                <span className="font-bold">Bold </span>
                <span className="font-extrabold">Extra bold</span>
              </p>
            </div>
            <div>
              <p className="text-small text-bone-mute">
                Geist weights 400 and 500, for body text and interface
              </p>
              <p className="mt-3">
                <span className="font-normal">Regular body text. </span>
                <span className="font-medium">Medium for emphasis.</span>
              </p>
              <p className="mt-2 text-small text-bone-soft">
                Small text for notes and secondary information.
              </p>
            </div>
          </div>
        </section>

        {/* Colour */}
        <section
          aria-labelledby="colour-title"
          className="mx-auto w-full max-w-wide px-gutter pt-24"
        >
          <h2 id="colour-title" className="font-display text-heading">
            Colour
          </h2>
          <p className="mt-6 max-w-measure text-bone-soft">
            Warm and muted means raw data. Cool and luminous means data with
            meaning. Contrast ratios are calculated with the WCAG formula.
          </p>
          <ul className="mt-10 border-b border-line">
            {swatches.map((swatch) => (
              <li
                key={swatch.hex}
                className="grid grid-cols-[2.5rem_1fr] items-center gap-x-4 gap-y-1 border-t border-line py-4 md:grid-cols-[2.5rem_11rem_6rem_1fr]"
              >
                <span
                  aria-hidden="true"
                  className="size-10 border border-line"
                  style={{ backgroundColor: swatch.hex }}
                />
                <span className="font-medium">{swatch.name}</span>
                <span className="col-start-2 text-small text-bone-soft tabular-nums md:col-start-auto">
                  {swatch.hex}
                </span>
                <span className="col-start-2 text-small text-bone-mute md:col-start-auto">
                  {swatch.role}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Hybrid colour: sphere accents */}
        <section
          aria-labelledby="accent-title"
          className="mx-auto w-full max-w-wide px-gutter pt-24"
        >
          <h2 id="accent-title" className="font-display text-heading">
            Sphere accents
          </h2>
          <p className="mt-6 max-w-measure text-bone-soft">
            Two restrained accents for the particle sphere. Violet joins cobalt
            and gold. Gold is the warm rim light. They are for graphics, never
            for text.
          </p>
          <ul className="mt-10 border-b border-line">
            {accentSwatches.map((swatch) => (
              <li
                key={swatch.hex}
                className="grid grid-cols-[2.5rem_1fr] items-center gap-x-4 gap-y-1 border-t border-line py-4 md:grid-cols-[2.5rem_11rem_6rem_1fr]"
              >
                <span
                  aria-hidden="true"
                  className="size-10 border border-line"
                  style={{ backgroundColor: swatch.hex }}
                />
                <span className="font-medium">{swatch.name}</span>
                <span className="col-start-2 text-small text-bone-soft tabular-nums md:col-start-auto">
                  {swatch.hex}
                </span>
                <span className="col-start-2 text-small text-bone-mute md:col-start-auto">
                  {swatch.role}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-10 text-small text-bone-mute">
            Target share of each colour in the sphere
          </p>
          <div
            className="mt-3 flex h-3 w-full max-w-3xl overflow-hidden"
            role="img"
            aria-label="Target colour share: ice 38%, cobalt 27%, violet 14%, bone 13%, gold 8%"
          >
            {sphereShare.map((part) => (
              <span
                key={part.name}
                style={{ width: `${part.percent}%`, backgroundColor: part.hex }}
              />
            ))}
          </div>
          <p className="mt-3 max-w-measure text-small text-bone-soft">
            Ice 38, cobalt 27, violet 14, bone 13, gold 8 (percent). A design
            target, not a measurement.
          </p>
        </section>

        {/* Intelligence sphere: static preview (Phase 3B). Isolated from the hero. */}
        <section
          aria-labelledby="sphere-title"
          className="mx-auto w-full max-w-wide px-gutter pt-24"
        >
          <h2 id="sphere-title" className="font-display text-heading">
            Intelligence sphere
          </h2>
          <p className="mt-6 max-w-measure text-bone-soft">
            Static preview of the real rendering component, drawn on a canvas.
            No rotation, movement or interaction yet. It is not part of the
            landing page.
          </p>

          <div className="mx-auto mt-12 w-full max-w-[46rem]">
            <IntelligenceSphere label="Large preview of the static particle sphere" />
          </div>
          <p className="mx-auto mt-3 max-w-[46rem] text-small text-bone-mute">
            Large desktop size. Lit from the upper left (warm) and the lower
            right (cool). The far side is dimmer and smaller, and a sparse halo
            surrounds the sphere.
          </p>

          <div className="mt-16 flex flex-wrap items-start gap-x-12 gap-y-10 border-t border-line pt-10">
            <div className="w-80 max-w-full">
              <IntelligenceSphere label="Phone-width preview of the static particle sphere" />
              <p className="mt-3 text-small text-bone-mute">
                Phone width (320 px), fewer particles
              </p>
            </div>
            <div className="w-44 max-w-full">
              <IntelligenceSphere label="Small preview of the static particle sphere" />
              <p className="mt-3 text-small text-bone-mute">Small (176 px)</p>
            </div>
          </div>

          <div className="mt-16 grid gap-12 border-t border-line pt-10 md:grid-cols-2">
            <div>
              <p className="text-small text-bone-mute">
                Particles by size of the sphere
              </p>
              <ul className="mt-4 text-bone-soft">
                <li className="flex justify-between border-b border-line py-2">
                  <span>560 px and wider</span>
                  <span className="tabular-nums">
                    {PARTICLE_COUNTS.high.toLocaleString("en-US")}
                  </span>
                </li>
                <li className="flex justify-between border-b border-line py-2">
                  <span>400 to 559 px</span>
                  <span className="tabular-nums">
                    {PARTICLE_COUNTS.medium.toLocaleString("en-US")}
                  </span>
                </li>
                <li className="flex justify-between border-b border-line py-2">
                  <span>Under 400 px</span>
                  <span className="tabular-nums">
                    {PARTICLE_COUNTS.low.toLocaleString("en-US")}
                  </span>
                </li>
              </ul>
              <p className="mt-6 text-small text-bone-mute">
                Layers at the largest size
              </p>
              <ul className="mt-4 text-bone-soft">
                <li className="flex justify-between border-b border-line py-2">
                  <span>Surface shell</span>
                  <span className="tabular-nums">
                    {sphereStats.layers[0].toLocaleString("en-US")}
                  </span>
                </li>
                <li className="flex justify-between border-b border-line py-2">
                  <span>Interior volume</span>
                  <span className="tabular-nums">
                    {sphereStats.layers[1].toLocaleString("en-US")}
                  </span>
                </li>
                <li className="flex justify-between border-b border-line py-2">
                  <span>Outer halo</span>
                  <span className="tabular-nums">
                    {sphereStats.layers[2].toLocaleString("en-US")}
                  </span>
                </li>
                <li className="flex justify-between border-b border-line py-2">
                  <span>Time ring (added to the sphere)</span>
                  <span className="tabular-nums">
                    {sphereStats.layers[3].toLocaleString("en-US")}
                  </span>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-small text-bone-mute">
                Colour share: target and measured in the particle data
              </p>
              <ul className="mt-4 text-bone-soft">
                {SPHERE_PALETTE.map((tone, index) => {
                  const [r, g, b] = tone.rgb;
                  const measured = (sphereStats.tones[index] / sphereStats.sphereCount) * 100;
                  return (
                    <li
                      key={tone.name}
                      className="flex items-center gap-3 border-b border-line py-2"
                    >
                      <span
                        aria-hidden="true"
                        className="size-4 border border-line"
                        style={{ backgroundColor: `rgb(${r} ${g} ${b})` }}
                      />
                      <span className="flex-1 capitalize">{tone.name}</span>
                      <span className="tabular-nums text-bone-mute">
                        target {Math.round(TONE_SHARE[index] * 100)}%
                      </span>
                      <span className="w-24 text-right tabular-nums">
                        measured {measured.toFixed(1)}%
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-4 max-w-measure text-small text-bone-mute">
                Shares are counted, not hoped for: each colour is given to an
                exact number of particles, placed in groups.
              </p>
            </div>
          </div>
        </section>

        {/* Actions, focus and status */}
        <section
          id="actions"
          aria-labelledby="actions-title"
          className="mx-auto w-full max-w-wide scroll-mt-8 px-gutter pt-24"
        >
          <h2 id="actions-title" className="font-display text-heading">
            Actions and status
          </h2>
          <div className="mt-10 grid gap-10 border-t border-line pt-8 md:grid-cols-2">
            <div>
              <p className="text-small text-bone-mute">Primary action and quiet link</p>
              <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-2">
                <a href="#main" className="btn-primary">
                  Primary action
                </a>
                <a href="#main" className="link-quiet">
                  Secondary link
                </a>
              </div>
              <p className="mt-4 max-w-measure text-small text-bone-soft">
                Press Tab to see the keyboard focus ring: ice blue, 2 px, with a
                3 px gap. It appears on every focusable element.
              </p>
            </div>
            <div>
              <p className="text-small text-bone-mute">Planned status</p>
              <p className="mt-4 flex flex-wrap items-center gap-3">
                <span className="badge-planned">Planned</span>
                <span className="text-bone-soft">
                  Designed, but not built yet.
                </span>
              </p>
              <p className="mt-4 max-w-measure text-small text-bone-soft">
                Every capability that does not exist yet will carry this
                indicator.
              </p>
            </div>
          </div>
        </section>

        {/* Light sections: the same components on paper */}
        <section
          aria-labelledby="light-title"
          className="surface-light mt-24 py-24"
        >
          <div className="mx-auto w-full max-w-wide px-gutter">
            <h2 id="light-title" className="font-display text-heading">
              Light sections
            </h2>
            <p className="mt-6 max-w-measure text-ink-soft">
              Problem and capabilities sections will sit on paper, with ink
              text. The same button, link and status indicator switch colours
              automatically inside a light section.
            </p>

            <div className="mt-10 grid gap-10 border-t border-paper-line pt-8 md:grid-cols-2">
              <div>
                <p className="text-small text-ink-mute">Actions on paper</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-2">
                  <a href="#main" className="btn-primary">
                    Primary action
                  </a>
                  <a href="#main" className="link-quiet">
                    Secondary link
                  </a>
                </div>
                <p className="mt-4 max-w-measure text-small text-ink-soft">
                  Press Tab here. The focus ring is deep cobalt on paper,
                  because ice blue almost disappears on a light background
                  (1.1:1).
                </p>
              </div>
              <div>
                <p className="text-small text-ink-mute">Planned status on paper</p>
                <p className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="badge-planned">Planned</span>
                  <span className="text-ink-soft">
                    Designed, but not built yet.
                  </span>
                </p>
              </div>
            </div>

            <div className="mt-10 bg-paper-raised p-8">
              <p className="font-display text-2xl font-semibold">
                Raised panel
              </p>
              <p className="mt-3 max-w-measure text-ink-soft">
                Body text in ink soft on a raised panel.
              </p>
              <p className="mt-2 text-small text-ink-mute">
                Notes in ink muted.
              </p>
            </div>

            <ul className="mt-10 border-b border-paper-line">
              {lightSwatches.map((swatch) => (
                <li
                  key={swatch.name}
                  className="grid grid-cols-[2.5rem_1fr] items-center gap-x-4 gap-y-1 border-t border-paper-line py-4 md:grid-cols-[2.5rem_11rem_6rem_1fr]"
                >
                  <span
                    aria-hidden="true"
                    className="size-10 border border-ink-mute"
                    style={{ backgroundColor: swatch.hex }}
                  />
                  <span className="font-medium">{swatch.name}</span>
                  <span className="col-start-2 text-small text-ink-soft tabular-nums md:col-start-auto">
                    {swatch.hex}
                  </span>
                  <span className="col-start-2 text-small text-ink-mute md:col-start-auto">
                    {swatch.role}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Spacing */}
        <section
          aria-labelledby="space-title"
          className="mx-auto w-full max-w-wide px-gutter pt-24 pb-section"
        >
          <h2 id="space-title" className="font-display text-heading">
            Space
          </h2>
          <p className="mt-6 max-w-measure text-bone-soft">
            A 4 px base scale. Text columns stop at 38 rem, wide layouts at 80
            rem.
          </p>
          <ul className="mt-10 border-t border-line pt-6">
            {spacingScale.map((px) => (
              <li key={px} className="flex items-center gap-4 py-1.5">
                <span className="w-10 text-right text-small text-bone-mute tabular-nums">
                  {px}
                </span>
                <span
                  aria-hidden="true"
                  className="h-2 bg-sand"
                  style={{ width: px }}
                />
              </li>
            ))}
          </ul>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
