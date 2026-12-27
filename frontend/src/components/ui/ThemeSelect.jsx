import { useTheme } from '../../context/ThemeContext';
import { tr } from '../../i18n/tr';

const OPTIONS = [['light', 'light_mode', 'Light'], ['dark', 'dark_mode', 'Dark'], ['system', 'computer', 'System']];

export default function ThemeSelect({ className = '' }) {
  const { theme, setTheme } = useTheme();
  return (
    <div role="group" aria-label={tr('Theme')} className={`flex h-9 items-center gap-0.5 rounded-full bg-line-soft p-0.5 ${className}`}>
      {OPTIONS.map(([value, icon, label]) => (
        <button key={value} type="button" onClick={() => setTheme(value)} aria-pressed={theme === value} title={tr(label)} aria-label={tr(label)}
          className={`flex h-8 flex-1 items-center justify-center rounded-full px-2 ${theme === value ? 'bg-panel text-ink shadow-card' : 'text-muted'}`}>
          <span className="material-symbols-outlined text-[18px]">{icon}</span>
        </button>
      ))}
    </div>
  );
}
