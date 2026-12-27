import FlowPanel from './FlowPanel';
import { useState } from 'react';
import { tr } from '../../i18n/tr';

/**
 * Keeps charts and summary figures behind one button so the table comes first.
 * `printable` content stays in the page (hidden on screen) so printed statements keep their totals.
 */
export default function ShowInsights({ children, printable = false }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-5">
      <button type="button" className="insight-toggle btn-secondary no-print" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="material-symbols-outlined">{open ? 'expand_less' : 'insights'}</span>
        {tr(open ? 'Hide insights' : 'Show insights')}
      </button>
      <FlowPanel open={open} printable={printable}>
        <div className="insight-body space-y-4 pt-4">{children}</div>
      </FlowPanel>
    </div>
  );
}
