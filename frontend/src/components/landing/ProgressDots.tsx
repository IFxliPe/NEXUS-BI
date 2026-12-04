/** One dot per act on the right edge. The scroll engine marks the current one with `data-on`. */
export function ProgressDots() {
  return (
    <div className="ld-progress" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <i key={i} data-el="dot" data-on={i === 0 ? "" : undefined} />
      ))}
    </div>
  );
}
