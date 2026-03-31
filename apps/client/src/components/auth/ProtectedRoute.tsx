// ---------------------------------------------------------------------------
// ProtectedRoute — redirects to /login when not authenticated — Milestone 1
// ---------------------------------------------------------------------------

import { Navigate, Outlet } from 'react-router';
import { useAuthStore } from '../../stores/authStore';

export function ProtectedRoute() {
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);

  if (!user || !accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
