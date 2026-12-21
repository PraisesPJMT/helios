import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Home } from '@/components/Home';
import { applyAppearance, loadAppearance } from '@/lib/appearance';
import '@/styles/app.css';

applyAppearance(loadAppearance());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Home />
  </StrictMode>,
);
