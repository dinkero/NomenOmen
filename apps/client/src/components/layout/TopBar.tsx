// ---------------------------------------------------------------------------
// TopBar — top navigation bar — Milestone 1
// ---------------------------------------------------------------------------

import { useAuth } from '../../hooks/useAuth';

export function TopBar() {
  const { user, logout, isLoggingOut } = useAuth();

  return (
    <header className="flex h-14 items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6">
      <div className="text-sm font-medium text-[var(--color-text-muted)]">
        BALDUR — D&amp;D 5e VTT
      </div>

      {user && (
        <div className="flex items-center gap-4">
          <span className="text-sm">{user.username}</span>
          <button
            onClick={() => logout()}
            disabled={isLoggingOut}
            className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs transition hover:bg-[var(--color-surface-alt)]"
          >
            {isLoggingOut ? 'Logging out…' : 'Log out'}
          </button>
        </div>
      )}
    </header>
  );
}
