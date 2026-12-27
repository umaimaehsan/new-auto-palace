import { useLayoutEffect, useRef } from 'react';

// Slide just the colored backing from the previous control. Links and labels
// stay in their true positions, including when the menu is scrolled or RTL.
export default function useSelection(key) {
  const group = useRef(null);
  const previous = useRef(null);
  useLayoutEffect(() => {
    const next = group.current?.querySelector('[aria-current="page"],[aria-selected="true"]');
    const last = previous.current;
    previous.current = next;
    if (!last?.isConnected || !next || last === next || !next.animate ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
        !window.KeyframeEffect || !('pseudoElement' in KeyframeEffect.prototype)) return;
    const x = last.offsetLeft - next.offsetLeft;
    const y = last.offsetTop - next.offsetTop;
    const width = last.offsetWidth / (next.offsetWidth || 1);
    const glide = next.animate([
      { transform: `translate(${x}px,${y}px) scaleX(${width})` },
      { transform: 'none' },
    ], { pseudoElement:'::before', duration:410, easing:'cubic-bezier(.32,.05,.19,1)' });
    return () => glide.cancel();
  }, [key]);
  return group;
}
