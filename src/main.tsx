import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import './index.css';
import { createLaunchSplash } from './ui/launchSplash';

// The launch overlay is already in index.html and painted before any script runs; it is released once there is something to show.
const launch = createLaunchSplash(document.getElementById('launch-splash') as HTMLDialogElement);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App launch={launch} />
  </StrictMode>,
);
