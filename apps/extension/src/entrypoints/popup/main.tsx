import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@yapshelf/ui/tokens.css';
import '@yapshelf/ui/fonts.css';
import '../../ui/styles.css';
import './popup.css';
import '@yapshelf/ui/pickers.css';
import { initAppearance } from '@yapshelf/workspace/theme';
import { Popup } from './Popup';

// Same appearance as the library page (same extension origin).
initAppearance();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
);
