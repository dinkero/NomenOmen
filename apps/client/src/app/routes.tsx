// ---------------------------------------------------------------------------
// React Router 7 route definitions — Milestone 1
// ---------------------------------------------------------------------------

import { createBrowserRouter } from 'react-router';

import { AppShell } from '../components/layout/AppShell';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';

// Pages
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { DashboardPage } from '../pages/DashboardPage';
import { CampaignPage } from '../pages/CampaignPage';
import { CharacterPage } from '../pages/CharacterPage';
import { CharacterCreatePage } from '../pages/CharacterCreatePage';

export const router = createBrowserRouter([
  // ── Public routes ───────────────────────────────────────────────────────
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },

  // ── Protected routes (require auth) ────────────────────────────────────
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'campaigns/:id', element: <CampaignPage /> },
          { path: 'characters/new', element: <CharacterCreatePage /> },
          { path: 'characters/:id', element: <CharacterPage /> },
        ],
      },
    ],
  },
]);
