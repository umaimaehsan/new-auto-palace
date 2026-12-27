import { tr } from '../../i18n/tr';
import { useState } from 'react';
import Modal from '../ui/Modal';
import FormField from '../ui/FormField';
import { parseError } from '../../api/client';

// Small popup to add one new name (category, manufacturer, vehicle model)
export default function QuickAddModal({ open, title, label, onSave, onClose }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => { setName(''); setError(''); onClose(); };

  const save = async () => {
    if (name.trim().length < 2) { setError(tr('Enter at least 2 characters.')); return; }
    setBusy(true);
    try {
      await onSave(name.trim());
      close();
    } catch (err) {
      setError(parseError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title={title} onClose={close} size="sm"
      footer={<><button className="btn-secondary" onClick={close}>{tr('Cancel')}</button><button className="btn-primary" onClick={save} disabled={busy}>{busy ? tr('Saving…') : tr('Add')}</button></>}>
      <FormField label={label} error={error} required>
        {(p) => <input {...p} className="input" value={name} onChange={(e) => { setName(e.target.value); setError(''); }} autoFocus />}
      </FormField>
    </Modal>
  );
}
