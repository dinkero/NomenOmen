// ---------------------------------------------------------------------------
// Sidebar — navigation sidebar — Milestone 1 + 2
// ---------------------------------------------------------------------------

import { NavLink } from 'react-router';

const mainLinks = [
  { to: '/', label: '🏠 Dashboard', end: true },
  { to: '/characters/new', label: '➕ New Character', end: false },
] as const;

const referenceLinks = [
  { to: '/srd/spells', label: '✨ Spell Browser' },
  { to: '/srd/items', label: '🛡 Item Browser' },
] as const;

const navLinkCls = ({ isActive }: { isActive: boolean }) =>
  `block rounded-md px-3 py-2 text-sm transition ${
    isActive
      ? 'bg-[var(--color-primary)] text-white'
      : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
  }`;

export function Sidebar() {
  return (
    <aside className="flex w-56 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface)]">
      {/* Logo */}
      <div className="flex h-14 items-center px-4">
        <span className="text-lg font-bold tracking-wide text-[var(--color-primary)]">
          ⚔ BALDUR
        </span>
      </div>

      {/* Main navigation */}
      <nav className="flex flex-1 flex-col gap-1 px-3 py-2">
        {mainLinks.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            className={navLinkCls}
          >
            {link.label}
          </NavLink>
        ))}
      </nav>

      {/* Reference section */}
      <div className="border-t border-[var(--color-border)] px-3 py-3 space-y-1">
        <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          SRD Reference
        </p>
        {referenceLinks.map((link) => (
          <NavLink key={link.to} to={link.to} className={navLinkCls}>
            {link.label}
          </NavLink>
        ))}
      </div>
    </aside>
  );
}
