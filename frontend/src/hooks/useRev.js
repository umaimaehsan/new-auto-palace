import { useLayoutEffect, useRef } from 'react';

// Fractions of the dial, with a slight lift off the throttle between two pulls.
// Keep the peak inside the physical stops, even on empty and full instruments.
const ease = 'cubic-bezier(.42,0,.38,1)';
export function revFrames(target, fuel = false) {
  const peak = Math.min(1, target * (fuel ? 1.018 : 1.042));
  return [
    [0, 0, 'cubic-bezier(.48,.02,.42,1)'],
    ...(!fuel ? [[.39, target * .46, ease], [.465, target * .43, 'cubic-bezier(.36,0,.38,1)']] : []),
    [.795, peak, ease],
    [.913, target * (fuel ? .996 : .99), ease],
    [1, target, 'linear'],
  ];
}

const duration = { stock: 2650, inventory: 2280, fuel: 1900, icon: 2140 };

// The inline SVG always carries the true reading. Animate only the presentation.
// Both tracks run on the document timeline, without rerendering React per frame.
export default function useRev(percent, span, kind) {
  const hand = useRef(null);
  const arc = useRef(null);
  const last = useRef(null);
  const target = Math.min(1, Math.max(0, percent / 100));
  const rotation = value => `rotate(${(value - .5) * span}deg)`;

  useLayoutEffect(() => {
    const node = hand.current;
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    // StrictMode repeats the initial effect with the same target. A genuinely
    // different target during the startup delay is already a live update.
    const initial = last.current == null || (last.current.initial && last.current.target === target);
    const start = last.current?.visible ?? 0;
    last.current = { target, initial, visible: target };
    if (!node?.animate || motion?.matches || start === target) return;

    const frames = initial
      ? revFrames(target, kind === 'fuel')
      : [[0, start, 'cubic-bezier(.22,.24,.28,1)'], [1, target, 'linear']];
    const delay = initial ? parseFloat(getComputedStyle(node).getPropertyValue('--rev-delay')) || 200 : 0;
    const options = { duration: initial ? duration[kind] : 460, fill: 'backwards', delay };
    const turn = node.animate(frames.map(([offset, value, easing]) => ({
      offset, easing, transform: `rotate(${(value - .5) * span}deg)`,
    })), options);
    const fill = arc.current?.animate(frames.map(([offset, value, easing]) => ({
      offset, easing, strokeDasharray: `${value * 100} 100`,
    })), options);
    const stop = () => { turn.cancel(); fill?.cancel(); };
    motion?.addEventListener?.('change', stop);
    window.addEventListener('beforeprint', stop);
    return () => {
      // During typing or a data refresh, pick up from the visible needle angle.
      if (turn.playState === 'running' && node.isConnected) {
        if (turn.currentTime == null || turn.currentTime <= delay) {
          last.current.visible = start;
        } else if (window.DOMMatrixReadOnly) {
          const matrix = new DOMMatrixReadOnly(getComputedStyle(node).transform);
          last.current.visible = .5 + Math.atan2(matrix.b, matrix.a) * 180 / Math.PI / span;
        }
      }
      motion?.removeEventListener?.('change', stop);
      window.removeEventListener('beforeprint', stop);
      stop();
    };
  }, [target, span, kind]);

  return {
    needle: { ref: hand, style: { transform: rotation(target) } },
    ring: { ref: arc, strokeDasharray: `${target * 100} 100` },
  };
}
