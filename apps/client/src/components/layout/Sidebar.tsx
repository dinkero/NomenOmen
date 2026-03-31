// ---------------------------------------------------------------------------
// Sidebar — navigation sidebar — Milestone 1
// ---------------------------------------------------------------------------

import { NavLink } from 'react-router';

const links = [
  { to: '/', label: '🏠 Dashboard' },
  { to: '/characters/new', label: '➕ New Character' },
] as const;

export function Sidebar() {
  return (
    <aside className="flex w-56 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface)]">
      <div className="flex h-14 items-center px-4">
        <span className="text-lg font-bold tracking-wide text-[var(--color-primary)]">
          ⚔ BALDUR
        </span>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-3 py-2">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === '/'}
            className={({ isActive }) =>
              `rounded-md px-3 py-2 text-sm transition ${
                isActive
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
              }`
            }
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
