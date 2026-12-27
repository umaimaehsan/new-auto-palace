import useRev from '../../hooks/useRev';
import DriveBy from '../layout/DriveBy';
import { CreditFuel } from '../ui/FuelGauge';
import { useState } from 'react';
import { formatNumber, formatPKR } from '../../utils/format';
import { tr } from '../../i18n/tr';
import './instruments.css';

// Keep the zero line at the same position for every day, even when returns exceed sales.
export default function BarChart({ items, title }) {
  const [active, setActive] = useState(null);
  const high = Math.max(0, ...items.map(i => i.value));
  const low = Math.min(0, ...items.map(i => i.value));
  const range = high - low || 1;
  const selected = items.find(i => i.key === active) || items[items.length - 1];
  return (
    <div className="sales-plot">
      <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
        <span className="font-semibold text-muted">{title}</span>
        <span className="tnum font-bold">{selected.label} · <bdi>{formatPKR(selected.value)}</bdi></span>
      </div>
      <div className="pistons" onMouseLeave={() => setActive(null)} onBlur={() => setActive(null)}>
        <div className="plot-grid" aria-hidden="true"><div style={{bottom: `${-low/range*100}%`}} /></div>
        {items.map((i, index) => {
          const current = i.key === selected.key;
          const Tag = i.onClick ? 'button' : 'div';
          const negative = i.value < 0;
          const amount = `${i.label} · ${formatPKR(i.value)}`;
          return (
            <Tag key={i.key} type={i.onClick ? 'button' : undefined} onClick={i.onClick} aria-label={amount} title={amount}
              tabIndex={i.onClick ? undefined : 0} role={i.onClick ? undefined : 'img'}
              onTouchStart={() => setActive(i.key)} onMouseEnter={() => setActive(i.key)} onFocus={() => setActive(i.key)}
              style={{'--bar-delay': `${100 + index * 76}ms`}}
              className={`piston ${current ? 'selected' : ''} ${negative ? 'loss' : ''}`}>
              <span className="piston-track">
                <span className="piston-rod" style={{bottom:`${(Math.min(0,i.value)-low)/range*100}%`,height:`${Math.abs(i.value)/range*100}%`}}>
                  <span className="piston-top">
                    {current && <DriveBy />}
                    <span className="tnum">{formatNumber(Math.round(i.value))}</span>
                  </span>
                  <span className="piston-fill" />
                </span>
              </span>
              <span className="piston-label">{i.label}</span>
            </Tag>
          );
        })}
      </div>
    </div>
  );
}

export function BalanceTracks({ items }) {
  const max = Math.max(...items.map(i => i.value)) || 1;
  return <div className="space-y-2">{items.map(i => {
    const Tag = i.onClick ? 'button' : 'div';
    return <Tag key={i.key} type={i.onClick ? 'button' : undefined} onClick={i.onClick} className="balance-track">
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="min-w-0 flex-[1_1_170px]">
          <span className="flex justify-between gap-3 text-body-sm">
            <span className="truncate" title={i.label}>{i.label}</span><bdi className="tnum shrink-0 font-bold">{formatPKR(i.value)}</bdi>
          </span>
          <span className="tread"><span className="chart-hbar" style={{width:`${i.value/max*100}%`}}/></span>
        </span>
        {i.customer && <CreditFuel customer={i.customer} compact />}
      </span>
    </Tag>;
  })}</div>;
}

// The gauge shows safe / total. Each group also has its exact count and drill-down.
export function StockGauge({ items }) {
  const total = items.reduce((n,i) => n + i.value, 0);
  const safe = items.find(i => i.key === 'safe');
  const fraction = total ? safe.value / total : 0;
  const { needle, ring } = useRev(fraction * 100, 240, 'stock');
  const arc = 'M28.99 141A82 82 0 1 1 171.01 141';
  return (
    <div className="stock-gauge">
      <div className="dial">
        <svg dir="ltr" viewBox="0 0 200 173" aria-hidden="true" fill="none">
          <path d={arc} stroke="rgb(var(--line-soft))" strokeWidth="14" />
          <path d={arc} className="dial-ring" stroke="#316aff" pathLength="100" {...ring} strokeWidth="14"/>
          {Array.from({length:41},(_,i) => <path key={i} d={i%5 ? 'M100 27v5' : 'M100 27v10'} stroke="rgb(var(--muted))"
            strokeWidth={i%5 ? 1 : 2.5} transform={`rotate(${-120+6*i} 100 100)`} />)}
          <g className="dial-hand" {...needle}>
            <path d="M100 38L105 102L95 102Z" fill="#fa643c"/>
            <circle cx="100" cy="100" r="8" fill="rgb(var(--ink))" /><circle cx="100" cy="100" r="3" fill="rgb(var(--panel))"/>
          </g>
          <g fill="rgb(var(--muted))" fontSize="10" textAnchor="middle">
            <text x="29" y="157">0</text><text x="171" y="157">100</text>
          </g>
        </svg>
        <span className="dial-value tnum"><bdi>{total ? `${Math.round(fraction*100)}%` : '—'}</bdi><small>{safe.label}</small></span>
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        {items.map(i => {
          const Tag = i.onClick ? 'button' : 'div';
          return <Tag key={i.key} type={i.onClick ? 'button' : undefined} onClick={i.onClick} className="stock-row">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{background:i.color}}/>
            <span className="flex-1 text-start">{i.label}</span><b className="tnum">{formatNumber(i.value)}</b>
            {i.onClick && <span className="material-symbols-outlined text-muted rtl:rotate-180" aria-hidden="true">chevron_right</span>}
          </Tag>;
        })}
        <div className="flex justify-between border-t border-line px-3 pt-2 text-body-sm text-muted">{tr('Total')}<b className="tnum">{formatNumber(total)}</b></div>
      </div>
    </div>
  );
}
