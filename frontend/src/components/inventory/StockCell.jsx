import { tr } from '../../i18n/tr';
import { Gauge } from '../ui/Fun';

// Shows quantity, a coloured bar and a Safe / Low / Empty label (like the Inventory design)
const LOOK = {
  in: { label: 'Safe', text: 'text-success', bar: 'bg-success' },
  low: { label: 'Low', text: 'text-warning', bar: 'bg-warning' },
  out: { label: 'Empty', text: 'text-danger', bar: 'bg-danger' },
};

export default function StockCell({ product }) {
  const look = LOOK[product.stockStatus];
  const min = product.minimumStock;
  const percent = min > 0 ? Math.min(100, (product.currentStock / (min * 2)) * 100) : product.currentStock > 0 ? 100 : 0;
  return (
    <div className="min-w-[120px]">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-label-lg tnum">
          {product.currentStock} <span className="text-body-sm font-normal text-muted">{product.unit?.abbreviation}</span>
        </span>
        <span className={`text-label-sm ${look.text}`}>{tr(look.label)}</span>
      </div>
      <Gauge percent={percent} />
      <p className={`mt-1 text-body-sm ${product.stockStatus === 'in' ? 'text-muted' : look.text}`}>
        {tr('Min: {v0}', { v0: min })}
        {product.rackLocation ? tr(' | Rack {v0}', { v0: product.rackLocation }) : ''}
      </p>
    </div>
  );
}
