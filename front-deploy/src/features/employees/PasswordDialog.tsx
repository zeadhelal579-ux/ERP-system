// Rotate the current employee's credential and discard the revoked session.
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { apiClient } from '@/lib/api-client';
import { Dialog } from '../operations/Controls';
export function PasswordDialog({ close }: { close: () => void }) {
  const { logout } = useAuth();
  const [busy, set] = useState(false),
    [error, report] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get('newPassword') !== form.get('confirm')) {
      report('New passwords must match.');
      return;
    }
    set(true);
    try {
      await apiClient.post('/auth/password', {
        currentPassword: form.get('currentPassword'),
        newPassword: form.get('newPassword'),
      });
      logout();
    } catch (e) {
      report(e instanceof Error ? e.message : 'Try again.');
      set(false);
    }
  }
  return (
    <Dialog title="Change password" close={close} busy={busy}>
      <form onSubmit={submit} className="space-y-4">
        <label className="field">
          Current password
          <input
            type="password"
            name="currentPassword"
            className="control"
            required
            autoComplete="current-password"
            maxLength={256}
          />
        </label>
        <label className="field">
          New password
          <input
            type="password"
            name="newPassword"
            required
            className="control"
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
          />
        </label>
        <label className="field">
          Confirm password
          <input
            type="password"
            name="confirm"
            required
            className="control"
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
          />
        </label>
        <p className="notice">
          Use 12–128 characters with at least 5 different characters. Sign in again on each device
          after saving.
        </p>
        {error && (
          <p role="alert" className="notice danger">
            {error}
          </p>
        )}
        <button disabled={busy} className="primary">
          Save and sign out
        </button>
      </form>
    </Dialog>
  );
}
