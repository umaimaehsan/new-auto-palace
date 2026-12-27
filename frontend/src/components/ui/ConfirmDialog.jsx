import { tr } from '../../i18n/tr';
import Modal from './Modal';

export default function ConfirmDialog({ open, title, message, confirmLabel = tr('Confirm'), danger = false, busy = false, onConfirm, onCancel }) {
  return (
    <Modal open={open} title={title} onClose={busy ? undefined : onCancel} size="sm"
      footer={
        <>
          <button className="btn-secondary" onClick={onCancel} disabled={busy}>{tr('Cancel')}</button>
          <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={busy}>
            {busy ? tr('Working…') : confirmLabel}
          </button>
        </>
      }>
      <p className="text-body-md text-ink-2">{message}</p>
    </Modal>
  );
}
