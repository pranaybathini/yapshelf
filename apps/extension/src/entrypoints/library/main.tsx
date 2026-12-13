import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@yapshelf/ui/tokens.css';
import '../../ui/styles.css';
import './library.css';
import { Library } from './Library';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Library />
  </StrictMode>,
);
