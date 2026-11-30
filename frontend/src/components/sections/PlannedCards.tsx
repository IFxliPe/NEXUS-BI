// The three floating interface cards around the Intelligence Sphere.
// They preview product areas that are NOT built yet, so each one carries the
// "Planned" badge and shows no business figures. The small drawings are dashed
// outlines: the same "designed, not built" signal as the badge.

type Schematic = "trend" | "columns" | "margin";

type PlannedCard = {
  title: string;
  description: string;
  schematic: Schematic;
  /** Position class (see .planned-card-* in globals.css). */
  place: string;
};

const CARDS: PlannedCard[] = [
  {
    title: "Business performance",
    description: "Revenue, costs and gross profit over time.",
    schematic: "trend",
    place: "planned-card-performance",
  },
  {
    title: "Data structure and validation",
    description: "Columns detected and checked before any calculation.",
    schematic: "columns",
    place: "planned-card-validation",
  },
  {
    title: "Profitability and margin",
    description: "Gross margin by category, with its formula shown.",
    schematic: "margin",
    place: "planned-card-margin",
  },
];

function SchematicDrawing({ kind }: { kind: Schematic }) {
  return (
    <svg
      viewBox="0 0 120 32"
      preserveAspectRatio="xMinYMid meet"
      className="planned-schematic h-7 w-28"
      aria-hidden="true"
      focusable="false"
    >
      {kind === "trend" && (
        <>
          <line x1="0" y1="31" x2="120" y2="31" className="schematic-axis" />
          <path d="M2 25 C 22 24, 30 17, 46 18 S 72 12, 86 13 S 106 6, 118 5" />
        </>
      )}
      {kind === "columns" && (
        <>
          {[0, 31, 62, 93].map((x) => (
            <g key={x}>
              <rect x={x + 1} y="1" width="26" height="8" rx="1" className="schematic-head" />
              <rect x={x + 1} y="13" width="26" height="6" rx="1" />
              <rect x={x + 1} y="23" width="26" height="6" rx="1" />
            </g>
          ))}
        </>
      )}
      {kind === "margin" && (
        <>
          <circle cx="16" cy="16" r="13" />
          <path d="M16 3 A 13 13 0 0 1 28.4 20" className="schematic-accent" />
          <line x1="40" y1="11" x2="118" y2="11" />
          <line x1="40" y1="21" x2="96" y2="21" />
        </>
      )}
    </svg>
  );
}

export function PlannedCards() {
  return (
    <ul aria-label="Planned product areas" className="planned-cards">
      {CARDS.map((card) => (
        <li key={card.title} className={`glass-card ${card.place}`}>
          <p className="text-small font-medium text-bone">{card.title}</p>
          <p className="mt-1 text-small text-bone-soft">{card.description}</p>
          <div className="mt-3 flex items-end justify-between gap-4">
            <SchematicDrawing kind={card.schematic} />
            <span className="badge-planned">Planned</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
