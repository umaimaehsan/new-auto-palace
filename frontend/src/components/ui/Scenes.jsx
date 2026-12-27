/** Small one-purpose illustrations for dashboard empty, low-stock and success states. */
export function FuelCan() {
  return (
    <svg viewBox="0 0 44 56" className="h-12 w-10 shrink-0 text-ink" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <path d="M13 10V3h18v7" />
      <rect x="4" y="10" width="36" height="43" rx="7" />
      <rect className="fuel-level fill-warning" x="8" y="42" width="28" height="7" rx="2" stroke="none" />
    </svg>
  );
}

export function EmptyRegister() {
  return (
    <svg viewBox="0 0 160 90" className="mx-auto h-24 text-ink" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g className="nap-bob"><path d="M20 6h8v10a5 5 0 0 0 10 0V6h8v14a13 13 0 0 1-26 0z" /><circle cx="33" cy="50" r="18" /><path d="M27 46h.1M39 46h.1M27 57q6 4 12 0" /></g>
      <path d="M78 84h74V60H78zM86 60l6-20h46l6 20M100 40V26h30v14M102 72h26" />
    </svg>
  );
}

/** Shared line-mascot head used by the scenes below. */
const Head = () => (
  <><path d="M38 8h8v10a6 6 0 0 0 12 0V8h8v16a14 14 0 0 1-28 0z" /><circle cx="52" cy="54" r="22" fill="rgb(var(--panel))" /></>
);
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };

/** Customer search. */
export function Binoculars() {
  return (
    <svg viewBox="0 0 104 96" className="mx-auto h-20 text-ink" {...line}>
      <Head />
      <g className="scan"><circle cx="41" cy="52" r="11" fill="rgb(var(--panel))" /><circle cx="63" cy="52" r="11" fill="rgb(var(--panel))" /><path d="M50 50h4M30 56l-8 22M74 56l8 22" /></g>
      <path d="M43 68q9 6 18 0" />
    </svg>
  );
}

/** Empty cart. */
export function Trolley() {
  return (
    <svg viewBox="0 0 96 70" className="mx-auto h-16 text-ink" {...line}>
      <g className="trolley"><path d="M10 10h12l10 34h42l10-24H27" /><circle cx="38" cy="56" r="6" /><circle cx="70" cy="56" r="6" /></g>
    </svg>
  );
}

const CONFETTI = ['#1F5EFF', '#F5A524', '#10B981', '#EF4444', '#5B8CFF'];

/** Sale completed: thumbs-up and one burst of confetti. Purely decorative: it never takes clicks. */
export function ThumbsUp() {
  return (
    <div className="pointer-events-none relative mx-auto w-fit" aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => (
        <span key={i} className="confetti" style={{ background: CONFETTI[i % 5], '--x': `${(i - 7.5) * 11}px`, '--d': `${(i % 4) * 0.07}s` }} />
      ))}
      <svg viewBox="0 0 104 96" className="pop h-20 text-ink" {...line}>
        <Head />
        <path d="M43 50h.1M61 50h.1M42 62q10 10 20 0" />
        <path d="M78 66h8v20h-8zM86 70q10 0 10-4t-8-4l2-10q0-6-6-4l-4 14" fill="rgb(var(--panel))" />
      </svg>
    </div>
  );
}
