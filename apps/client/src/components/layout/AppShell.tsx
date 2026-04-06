// ---------------------------------------------------------------------------
// AppShell — Sidebar + TopBar + main content area with fantasy background
// ---------------------------------------------------------------------------

import { Outlet } from 'react-router';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { FantasyBackground } from './FantasyBackground';

export function AppShell() {
  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', position: 'relative' }}>
      {/* Ambient animated background behind everything */}
      <FantasyBackground />

      {/* Sidebar */}
      <div style={{ position: 'relative', zIndex: 10 }}>
        <Sidebar />
      </div>

      {/* Main column */}
      <div
        style={{
          display: 'flex',
          flex: 1,
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
          zIndex: 10,
        }}
      >
        <TopBar />
        <main
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '1.75rem 2rem',
          }}
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
