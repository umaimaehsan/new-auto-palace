import useRev from '../../hooks/useRev';
/** Decorative instrument icons. Only the stock chart represents a percentage. */
function Instrument({ kind }) {
  const { needle } = useRev(75, 180, 'icon');
  return <svg dir="ltr" viewBox="0 0 60 60" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === 'sales' ? <g stroke="currentColor" className="text-primary-container">
      <circle cx="30" cy="30" r="30" fill="currentColor" fillOpacity=".09" stroke="none" />
      <path d="M14 41a19 19 0 1 1 32 0M17 22l3 3M30 16v4M13 33h4M43 33h4"/>
      <path className="metric-hand" d="M30 32V15" {...needle} />
      <circle cx="30" cy="32" r="3" fill="currentColor"/>
    </g> : kind === 'payments' ? <g stroke="currentColor" className="text-tertiary">
      <circle cx="30" cy="30" r="30" fill="currentColor" fillOpacity=".09" stroke="none"/>
      <circle cx="30" cy="30" r="19"/><circle cx="30" cy="30" r="13" strokeDasharray="2 6.17" />
      <path d="M30 23v14m-6-6 6 6 6-6"/>
    </g> : <g stroke="currentColor" className="text-warn-fg">
      <circle cx="30" cy="30" r="30" fill="#f5a524" fillOpacity=".14" stroke="none"/>
      <path d="M18 23h18v21H18zM18 30h18M19 23v-6q0-2 2-2h12q3 0 3 3v5M41 19l5 6v14q-2 6-6 1v-7q0-4-4-4M15 45h24"/>
      <path d="M23 39h8" stroke="#f5a524" strokeWidth="5"/>
    </g>}
  </svg>;
}

export default function Metric({ label, value, kind, onClick }) {
  return (
    <button type="button" className="metric card text-start hover:border-primary-container" onClick={onClick} disabled={!onClick}>
      <span className="metric-label">{label}</span>
      <span className="metric-number tnum"><bdi>{value}</bdi></span>
      <span className="metric-icon"><Instrument kind={kind} /></span>
    </button>
  );
}
