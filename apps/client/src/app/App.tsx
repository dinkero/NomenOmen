// ---------------------------------------------------------------------------
// App — Root component with providers and router — Milestone 1
// ---------------------------------------------------------------------------

import { RouterProvider } from 'react-router';
import { Providers } from './providers';
import { router } from './routes';

export function App() {
  return (
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  );
}
