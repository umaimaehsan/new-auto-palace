import useRev from '../../hooks/useRev';
/** Small shop-themed animations. All of them stop when the device asks for reduced motion. */
import { useEffect, useState } from 'react';

export function Gears() {
  return (
    <svg width="78" height="60" viewBox="0 0 130 100" aria-hidden="true" className="text-primary-container">
      <g className="nap-g1"><circle cx="40" cy="45" r="22" fill="none" stroke="currentColor" strokeWidth="7" strokeDasharray="8.64 8.64" /><circle cx="40" cy="45" r="19" fill="currentColor" /><circle cx="40" cy="45" r="7" fill="rgb(var(--panel))" /></g>
      <g className="nap-g2 text-accent"><circle cx="84" cy="57" r="14" fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray="8.8 8.8" /><circle cx="84" cy="57" r="12" fill="currentColor" /><circle cx="84" cy="57" r="5" fill="rgb(var(--panel))" /></g>
    </svg>
  );
}

export function Mascot({ className = 'h-24' }) {
  return (
    <svg viewBox="0 0 100 120" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`mx-auto text-ink nap-bob ${className}`}>
      <path d="M30 8h12v14a8 8 0 0 0 16 0V8h12v22a20 20 0 0 1-40 0z" /><circle cx="50" cy="70" r="28" fill="rgb(var(--panel))" />
      <circle className="nap-eye" cx="40" cy="66" r="3.5" fill="currentColor" /><circle className="nap-eye" cx="60" cy="66" r="3.5" fill="currentColor" />
      <path d="M41 78q9 8 18 0M42 98v14M58 98v14" />
    </svg>
  );
}

export function Gauge({ percent }) {
  const { needle } = useRev(percent, 144, 'inventory');
  return (
    <svg viewBox="0 0 200 112" dir="ltr" aria-hidden="true" className="w-16">
      <path d="M20 100a80 80 0 0 1 160 0" pathLength="100" fill="none" stroke="#d9776a" strokeWidth="16" strokeDasharray="38 100" />
      <path d="M20 100a80 80 0 0 1 160 0" pathLength="100" fill="none" stroke="#7aa55c" strokeWidth="16" strokeDasharray="58 100" strokeDashoffset="-42" />
      <line className="nap-needle" {...needle} x1="100" y1="100" x2="100" y2="32" stroke="rgb(var(--ink))" strokeWidth="9" strokeLinecap="round" />
      <circle cx="100" cy="100" r="11" fill="rgb(var(--ink))" />
    </svg>
  );
}

/** Credit ring shaped like a tyre; wobbles when the customer is over the limit. */
export function TyreRing({ percent, tone }) {
  const color = percent > 100 ? '#cf5a4a' : tone === 'ok' || percent < 70 ? '#4a8760' : '#d9a441';
  return (
    <svg viewBox="0 0 140 140" aria-hidden="true" className={`w-24 ${percent > 100 ? 'nap-wobble' : ''}`}>
      <circle cx="70" cy="70" r="60" fill="none" stroke="rgb(var(--line))" strokeWidth="11" />
      <circle className="nap-ring" cx="70" cy="70" r="60" fill="none" stroke={color} strokeWidth="11" strokeLinecap="round" pathLength="100" strokeDasharray={`${Math.min(percent, 100)} 100`} transform="rotate(-90 70 70)" />
      <text x="70" y="79" textAnchor="middle" fontSize="26" fontWeight="700" fill="rgb(var(--ink))">{percent}%</text>
    </svg>
  );
}

/** Counts up to the first number inside `value` ("Rs. 1,200" or 8). Shows the final value where motion is unavailable. */
export function CountUp({ value }) {
  const [k, setK] = useState(1);
  useEffect(() => {
    if (!window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let frame;
    let start;
    const step = (now) => {
      start ??= now;
      const next = Math.min((now - start) / 1100, 1);
      setK(next);
      if (next < 1) frame = requestAnimationFrame(step);
    };
    setK(0);
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  if (k === 1 || (typeof value !== 'string' && typeof value !== 'number')) return value;
  return String(value).replace(/\d[\d,]*(\.\d+)?/, (m, dec) => {
    const places = dec ? dec.length - 1 : 0;
    const n = Number(m.replace(/,/g, '')) * (1 - (1 - k) ** 3);
    return n.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places });
  });
}
