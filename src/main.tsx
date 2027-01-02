import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
// After the base: they share its specificity.
import './ui.css';
import './moveArt.css';
import './rosterArt.css';
import './otherSeries.css';
import './duelArt.css';
import './setupArt.css';
import './coverArt.css';
import './moveRows.css';
import { PrefsProvider } from './i18n';
import { initPwaUpdates } from './pwaUpdate';
import UpdatePrompt from './components/UpdatePrompt';
import OfflineIndicator from './components/OfflineIndicator';
import { initCloudSync } from './cloud/sync';

initCloudSync();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <PrefsProvider>
      <App />
      <OfflineIndicator />
      <UpdatePrompt />
    </PrefsProvider>
  </React.StrictMode>
);

initPwaUpdates();
