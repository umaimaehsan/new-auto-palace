import { tr } from '../i18n/tr';
import { Link } from 'react-router-dom';

export default function Forbidden() {
  return (
    <div className="card mx-auto mt-10 flex max-w-lg flex-col items-center gap-3 p-10 text-center" role="alert">
      <span className="material-symbols-outlined icon-fill text-[48px] text-warning">lock</span>
      <h1 className="text-headline-md text-ink">{tr('Access restricted')}</h1>
      <p className="text-body-md text-muted">{tr('Your role does not include permission for this screen. If you need access, ask the store owner to update your permissions.')}</p>
      <Link to="/dashboard" className="btn-primary mt-2">{tr('Back to dashboard')}</Link>
    </div>
  );
}
