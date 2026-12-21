import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { initPwaInstallCapture } from './utils/pwaInstall';
import { initPwaAutoRefresh } from './utils/pwaUpdate';

initPwaInstallCapture();
initPwaAutoRefresh();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
