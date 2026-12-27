import useRev from '../../hooks/useRev';
import { tr } from '../../i18n/tr';
import { formatNumber, formatPKR } from '../../utils/format';
import { creditUsage } from '../../utils/customer';
import './fuel-gauge.css';

// The gauge is a visual hint only. It never changes prices or credit decisions.
const LOW_MARKUP = 10;
const clamp = n => Math.min(100, Math.max(0, n));
const valid = n => n != null && n !== '' && Number.isFinite(Number(n));
const cents = n => Math.round(Number(n) * 100);
const percent = n => formatNumber(Math.round(n * 10) / 10);
const arc = 'M14 66 A52 52 0 0 1 118 66';

function FuelGauge({ level, tone, title, value, caption, compact }) {
  const { needle, ring } = useRev(level, 180, 'fuel');
  const description = [title, value, caption].filter(Boolean).join(' · ');
  return (
    <span className={`fuel-readout fuel-${tone}${compact ? ' fuel-mini' : ''}`} title={description} role="img" aria-label={description}>
      <svg viewBox="0 0 132 86" dir="ltr" aria-hidden="true">
        <path d="M2 66a64 64 0 0 1 128 0v10q0 8-8 8H10q-8 0-8-8z" fill="#091427" stroke="#384964" strokeWidth="2"/>
        <path d={arc} stroke="#34445b" strokeWidth="8" fill="none"/>
        <path d={arc} pathLength="100" stroke="var(--fuel)" strokeWidth="8" {...ring} fill="none" className="fuel-arc"/>
        {Array.from({length:21},(_,i) => <path key={i} d={i%5 ? 'M66 23v4' : 'M66 23v8'}
          transform={`rotate(${i*9-90} 66 66)`} stroke={i<3 ? '#ff796d' : '#dbe7fb'} strokeWidth={i%5 ? 1.25 : 2.5}/>)}
        <g fill="#eef5ff" fontSize="14" fontWeight="700" textAnchor="middle">
          <text x="15" y="80" fill="#ff9888">E</text><text x="117" y="80">F</text>
        </g>
        <g fill="none" stroke="#b4c8e4" strokeWidth="2" strokeLinejoin="round">
          <path d="M58 52h13M60 52V38h9v14M60 44h9M69 45q3 0 3 3t3 0v-6l-3-3"/>
        </g>
        <g className="fuel-hand" {...needle}>
          <path d="M66 19L70 68H62Z" fill="#fff" stroke="#0c192e" strokeWidth="1.2"/>
          <circle cx="66" cy="66" r="7" fill="#0e1c32" stroke="var(--fuel)" strokeWidth="3"/>
        </g>
      </svg>
      <span className="fuel-copy">
        {!compact && <span className="text-muted">{title}</span>}
        <b className="tnum">{value}</b>
        {caption && <span className="text-muted">{caption}</span>}
      </span>
    </span>
  );
}

export function CreditFuel({ customer, change = 0, compact = false, title = tr('Credit remaining') }) {
  if (!customer || customer.isWalkIn || !valid(customer.creditLimit) || !valid(customer.balance) || !valid(change)) return null;
  const limit = cents(customer.creditLimit);
  const balance = cents(customer.balance) + cents(change);
  const remaining = limit - balance;
  const usage = creditUsage(balance, limit);
  if (limit <= 0 && balance === 0) return compact ? null : <span className="text-body-sm text-muted">{tr('No credit allowed')}</span>;
  if (limit <= 0 && balance < 0) return <span className="text-body-sm text-ok-fg">{tr('Advance {v0}', {v0: formatPKR(-balance/100)})}</span>;

  const level = limit > 0 ? clamp(100 * remaining / limit) : 0;
  const tone = remaining <= 0 ? 'red' : usage.tone === 'warning' ? 'amber' : 'green';
  const value = remaining < 0 ? tr('Over by {v0}', { v0: formatPKR(-remaining/100) })
    : remaining === 0 ? tr('At limit') : tr('{v0} left', { v0: formatPKR(remaining/100) });
  const caption = balance < 0 ? tr('Advance {v0}', {v0:formatPKR(-balance/100)})
    : limit === 0 ? tr('No credit allowed')
    : remaining > 0 ? tr('{v0}% remaining', { v0: percent(level) })
    : tr('{v0}% used', { v0: percent(usage.percent) });
  return <FuelGauge {...{level, tone, title, value, caption, compact}} />;
}

export function PriceFuel({ price, cost, title = tr('Retail markup'), compact = false }) {
  if (!valid(price) || !valid(cost) || cents(cost) <= 0 || cents(price) < 0) return null;
  const gain = cents(price) - cents(cost);
  const markup = 100 * gain / cents(cost);
  const tone = gain < 0 ? 'red' : markup < LOW_MARKUP ? 'amber' : 'green';
  const status = gain < 0 ? tr('Below cost') : gain === 0 ? tr('At cost') : markup < LOW_MARKUP ? tr('Low markup') : tr('Markup');
  const value = gain === 0 ? status : !compact && tone === 'green'
    ? `${percent(markup)}%` : `${status} · ${percent(markup)}%`;
  const caption = compact ? null : tr('{v0} per unit', {v0:formatPKR(gain/100)});
  return <FuelGauge {...{tone, title, value, caption, compact}} level={markup} />;
}
