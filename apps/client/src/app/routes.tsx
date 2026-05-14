// ---------------------------------------------------------------------------
// React Router 7 route definitions — Milestone 1 + 2 + 3-4 (maps)
// ---------------------------------------------------------------------------

import { createBrowserRouter, Navigate, useParams } from 'react-router';

import { AppShell } from '../components/layout/AppShell';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';

// Pages
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { DashboardPage } from '../pages/DashboardPage';
import { CampaignPage } from '../pages/CampaignPage';
import { CharacterPage } from '../pages/CharacterPage';
import { CharacterCreatePage } from '../pages/CharacterCreatePage';
import { MapPage } from '../pages/MapPage';
import { CharacterImportPage } from '../pages/CharacterImportPage';
// Milestone 2 — SRD browsers
import { SrdSpellBrowserPage } from '../pages/SrdSpellBrowserPage';
import { SrdItemBrowserPage } from '../pages/SrdItemBrowserPage';
import { CustomContentImportPage } from '../pages/CustomContentImportPage';
import { ContentLibraryPage } from '../pages/ContentLibraryPage';

/**
 * Wrapper that forces React to mount a fresh CampaignPage when the `id`
 * route param changes. This prevents "rendered more hooks than previous render"
 * errors that occur when React tries to reconcile the old fiber with new code
 * after an HMR update or navigation to a different campaign.
 */
function KeyedCampaignPage() {
  const { id } = useParams<{ id: string }>();
  return <CampaignPage key={id} />;
}

export const router = createBrowserRouter([
  // ── Public routes ───────────────────────────────────────────────────────
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },

  // ── Protected routes (require auth) ────────────────────────────────────
  {
    element: <ProtectedRoute />,
    children: [
      // ── Full-screen VTT session (no AppShell sidebar/topbar) ────────────
      // Primary campaign-based session route (uses campaign.activeMapId)
      {
        path: 'campaigns/:campaignId/session',
        element: <MapPage />,
      },
      // Legacy map-specific route — redirects into the campaign session page
      // so old deep-links continue to work.
      {
        path: 'campaigns/:campaignId/maps/:mapId',
        element: <MapPage />,
      },

      // ── Standard app shell for the rest ─────────────────────────────────
      {
        element: <AppShell />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'campaigns/:id', element: <KeyedCampaignPage /> },
          { path: 'characters/new', element: <CharacterCreatePage /> },
          { path: 'characters/import', element: <CharacterImportPage /> },
          { path: 'characters/:id', element: <CharacterPage /> },
          // Milestone 2 — SRD reference browsers
          { path: 'srd/spells', element: <SrdSpellBrowserPage /> },
          { path: 'srd/items', element: <SrdItemBrowserPage /> },
          // Milestone 5 — Custom content import (DM only)
          { path: 'campaigns/:id/import-content', element: <CustomContentImportPage /> },
          // Content Library — 5etools campaign content browser (Phase 5)
          { path: 'campaigns/:id/content', element: <ContentLibraryPage /> },
        ],
      },
    ],
  },
]);
