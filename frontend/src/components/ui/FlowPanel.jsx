import { useLayoutEffect, useRef, useState } from 'react';

// Measure the inner content so the outer panel can ease to its new height,
// including when data arrives after opening or a different chart is selected.
export default function FlowPanel({ open = true, printable = false, children }) {
  const inner = useRef(null);
  const [keep, setKeep] = useState(open);
  useLayoutEffect(() => {
    const content = inner.current;
    const panel = content.parentElement;
    if (!window.ResizeObserver) return;
    const measure = () => panel.style.setProperty('--content-height', content.offsetHeight + 'px');
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (open) {
      setKeep(true);
      return;
    }
    // Keep the outgoing content in place only for the duration of the collapse.
    const panel = inner.current.parentElement;
    const transition = panel.getAnimations?.().find(a => a.transitionProperty === 'height');
    if (!transition) { setKeep(false); return; }
    let current = true;
    transition.finished.finally(() => { if (current) setKeep(false); }).catch(() => {});
    return () => { current = false; };
  }, [open]);

  return <div className={`flow-panel${printable ? ' print-panel' : ''}`} data-open={open}
    inert={open ? undefined : ''} aria-hidden={!open}>
    <div className="flow-inner" ref={inner}>{(open || keep || printable) && children}</div>
  </div>;
}
