import { useState } from 'react';
import type { QuickLoginUser, User } from '@productmap/shared';
import { useQuickLogin, useQuickLoginUsers } from '@/lib/api';
import { UserAvatar } from '@/components/UserAvatar';

/** "Admin · ProductMap (owner)": what this account lets you test. */
function describeAccess(user: QuickLoginUser): string {
  const role = user.role === 'admin' ? 'Admin' : 'Member';
  const projects = user.projects.map((p) => `${p.name} (${p.role})`);
  return [role, projects.length ? projects.join(', ') : 'no projects'].join(' · ');
}

/** Local testing aid: one-press sign-in. Renders nothing unless the API has QUICK_LOGIN on. */
export function QuickLogin({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const { data: users } = useQuickLoginUsers();
  const quickLogin = useQuickLogin();
  const [error, setError] = useState('');

  if (!users?.length) return null;

  function pick(userId: string) {
    setError('');
    quickLogin.mutate(userId, {
      onSuccess: onSignedIn,
      onError: () => setError("Couldn't sign in as that user. Reload to refresh the list."),
    });
  }

  return (
    <section aria-labelledby="quick-login-heading" className="mt-8 border-t border-line pt-6">
      <h2 id="quick-login-heading" className="text-sm font-semibold text-ink">Quick login</h2>
      <p className="mt-1 text-xs text-muted-foreground">Local testing only. Pick an account to use.</p>
      <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto">
        {users.map((user) => (
          <li key={user.id}>
            <button
              type="button"
              onClick={() => pick(user.id)}
              disabled={quickLogin.isPending}
              className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-left hover:bg-wash disabled:opacity-50"
            >
              <UserAvatar user={user} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink">{user.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{describeAccess(user)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  );
}
