import { tr } from '../../i18n/tr';
import { useEffect, useRef, useState } from 'react';
import { productsApi } from '../../api/services';
import { useDebounce } from '../../hooks/useDebounce';

/**
 * Product search for the purchase screen: type a name, SKU, part number or barcode.
 * Only active products are listed. A scanner types the barcode and presses Enter, which picks the first match.
 * Uses /products, which never sends the product's own cost.
 */
export default function ProductPicker({ onPick }) {
  const [text, setText] = useState('');
  const [results, setResults] = useState([]);
  const [state, setState] = useState('idle'); // idle | loading | error
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const q = useDebounce(text, 250);

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); setState('idle'); return undefined; }
    let alive = true;
    setState('loading');
    productsApi.list({ q: q.trim(), limit: 8, status: 'active' })
      .then((res) => { if (alive) { setResults(res.items); setState('idle'); } })
      .catch(() => alive && setState('error'));
    return () => { alive = false; };
  }, [q]);

  // close the list when clicking elsewhere
  useEffect(() => {
    const close = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const pick = (p) => { onPick(p); setText(''); setResults([]); setOpen(false); };

  return (
    <div ref={box} className="relative">
      <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">search</span>
      <input aria-label={tr('Search product to add')} className="input !ps-10" placeholder={tr('Search part name, code, part number or scan barcode…')}
        value={text} onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (results[0]) pick(results[0]); } }} />
      {open && text.trim().length >= 2 && (
        <ul role="listbox" aria-label={tr('Matching products')} className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-line bg-panel shadow-modal">
          {state === 'loading' && <li className="p-3 text-body-sm text-muted">{tr('Searching…')}</li>}
          {state === 'error' && <li className="p-3 text-body-sm text-danger">{tr('Could not search. Try again.')}</li>}
          {state === 'idle' && results.length === 0 && <li className="p-3 text-body-sm text-muted">{tr('No active product matches “{v0}”.', { v0: text })}</li>}
          {results.map((p) => (
            <li key={p.id} role="option" aria-selected="false">
              <button type="button" onClick={() => pick(p)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-start hover:bg-info-bg">
                <span className="min-w-0">
                  <span className="block truncate text-label-lg">{p.name}</span>
                  <span className="block font-mono text-body-sm text-muted">{p.sku}{p.partNumbers[0] ? ` · ${p.partNumbers[0].partNumber}` : ''}</span>
                </span>
                <span className="shrink-0 text-body-sm text-muted tnum">{tr('On shelf: {v0}', { v0: p.currentStock })}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
