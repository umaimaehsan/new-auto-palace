import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthCard from '../components/AuthCard';
import FormField from '../components/ui/FormField';
import { passwordApi } from '../api/services';
import { parseError } from '../api/client';
import { tr } from '../i18n/tr';

export default function ForgotPassword() {
  const [identifier, setIdentifier] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!identifier.trim()) { setError(tr('Enter your username or email.')); return; }
    setBusy(true); setError('');
    try {
      await passwordApi.forgot(identifier.trim());
      setSent(true);
    } catch (err) {
      const { status, message } = parseError(err);
      setError(status === 429 ? tr('Too many requests. Please wait 15 minutes and try again.') : message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title={tr('Forgot password')} subtitle={tr('We will email you a link that works once, for 30 minutes.')}>
      {sent ? (
        <div className="space-y-3">
        <p role="status" className="rounded-lg border border-info-line bg-info-bg p-3 text-body-md text-info-fg">
          {tr('If your staff account has an email address, check its inbox and spam folder for a reset link.')}
        </p>
        <p className="text-body-sm text-muted">{tr('No email? Ask the owner to check your saved staff email or reset your password in Staff & Access.')}</p>
        <button type="button" className="btn-secondary" onClick={() => setSent(false)}>{tr('Try again')}</button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormField label={tr('Username or Email')} error={error} required>
            {(p) => <input {...p} className="input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" autoFocus />}
          </FormField>
          <button className="btn-primary w-full" disabled={busy}>{tr(busy ? 'Sending…' : 'Send reset link')}</button>
          <p className="text-body-sm text-muted">{tr('No email on your account? Ask the shop owner to reset your password.')}</p>
        </form>
      )}
      <Link to="/reset-password" className="mt-4 block text-label-md text-primary">{tr('Paste reset link')}</Link>
      <Link to="/login" className="mt-5 inline-block text-label-md text-primary hover:underline">{tr('Back to login')}</Link>
    </AuthCard>
  );
}
