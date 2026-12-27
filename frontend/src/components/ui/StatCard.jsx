import { CountUp } from './Fun';

const TONES = {
  primary: { bg: 'bg-[#1F5EFF14]', fg: 'text-primary-container' },
  success: { bg: 'bg-[#10B9811A]', fg: 'text-success' },
  warning: { bg: 'bg-[#CA8A041A]', fg: 'text-warning' },
  danger: { bg: 'bg-[#EF44441A]', fg: 'text-danger' },
  neutral: { bg: 'bg-[#64748B1A]', fg: 'text-muted' },
};

/** KPI card: 44px tinted icon tile, headline number, helper line. */
export default function StatCard({ label, value, helper, icon, tone = 'primary', loading }) {
  const t = TONES[tone];
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-label-md text-muted">{label}</p>
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${t.bg} ${t.fg}`}>
          <span className="material-symbols-outlined">{icon}</span>
        </span>
      </div>
      <p className="mt-1 text-headline-lg tnum text-ink">{loading ? <span className="inline-block h-8 w-16 animate-pulse rounded bg-line-soft" /> : <CountUp value={value} />}</p>
      {helper && <p className="mt-1 text-body-sm text-muted">{helper}</p>}
    </div>
  );
}
