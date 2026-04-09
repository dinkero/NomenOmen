// ---------------------------------------------------------------------------
// AppShell — TopBar + full-width main content area (no sidebar)
// ---------------------------------------------------------------------------

import { Outlet } from 'react-router';
import { TopBar } from './TopBar';
import { FantasyBackground } from './FantasyBackground';

export function AppShell() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', position: 'relative' }}>
      {/* Ambient animated background behind everything */}
      <FantasyBackground />

      {/* Top navigation bar */}
      <div style={{ position: 'relative', zIndex: 20 }}>
        <TopBar />
      </div>

      {/* Main content */}
      <main
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '2.5rem 2.5rem',
          position: 'relative',
          zIndex: 10,
        }}
      >
        <Outlet />
      </main>
    </div>
  );
}
