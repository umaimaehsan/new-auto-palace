import { tr } from '../../i18n/tr';
export default function Pagination({ meta, onPage, label = 'records' }) {
  if (!meta) return null;
  const { page, totalPages, total, limit } = meta;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);
  return (
    <nav aria-label={tr('Pagination')} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
      <p className="text-body-sm text-muted tnum">{tr('Showing {v0}–{v1} of {v2} {v3}', { v0: from, v1: to, v2: total, v3: label })}</p>
      <div className="flex items-center gap-1">
        <button className="btn-secondary !h-8 !px-2" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={tr('Previous page')}>
          <span className="material-symbols-outlined rtl:rotate-180">chevron_left</span>
        </button>
        <span className="px-2 text-body-sm text-ink-2 tnum">{tr('Page {v0} / {v1}', { v0: page, v1: totalPages })}</span>
        <button className="btn-secondary !h-8 !px-2" disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label={tr('Next page')}>
          <span className="material-symbols-outlined rtl:rotate-180">chevron_right</span>
        </button>
      </div>
    </nav>
  );
}
