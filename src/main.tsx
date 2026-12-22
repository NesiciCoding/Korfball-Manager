import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

// Research spike (issue #40): only reachable with ?proto3d, never from the game itself.
const Prototype3D = lazy(() => import('./ui/prototype3d/Prototype3D'));
const prototype = new URLSearchParams(window.location.search).has('proto3d');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {prototype ? (
      <Suspense fallback={null}>
        <Prototype3D />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
