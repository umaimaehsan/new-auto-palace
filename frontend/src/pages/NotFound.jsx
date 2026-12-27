import { tr } from '../i18n/tr';
import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="card mx-auto mt-10 flex max-w-lg flex-col items-center gap-3 p-10 text-center">
      <span className="material-symbols-outlined text-[48px] text-faint">travel_explore</span>
      <h1 className="text-headline-md text-ink">{tr('Page not found')}</h1>
      <p className="text-body-md text-muted">{tr('The page you are looking for does not exist or may have been moved.')}</p>
      <Link to="/dashboard" className="btn-primary mt-2">{tr('Back to dashboard')}</Link>
    </div>
  );
}
