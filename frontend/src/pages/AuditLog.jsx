import { tr } from '../i18n/tr';
import PageHeader from '../components/ui/PageHeader';
import AuditLogPanel from '../components/AuditLogPanel';

export default function AuditLog() {
  return (
    <>
      <PageHeader title={tr('Activity History')} badges={<span className="badge-success !rounded">{tr('Cannot be edited')}</span>}
        subtitle={tr('See who added, changed or removed something, and when. Passwords are never shown here.')} />
      <AuditLogPanel />
    </>
  );
}
