export default function PageHeader({ title, subtitle, badges, actions }) {
  return (
    <div className="page-heading mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {badges && <div className="mb-2 flex flex-wrap gap-2">{badges}</div>}
        <h1 className="text-headline-lg-mobile text-ink md:text-headline-lg">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-body-md text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
