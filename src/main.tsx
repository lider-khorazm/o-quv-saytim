import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { ThemeProvider } from './context/ThemeContext';
import { BackgroundProvider } from './context/BackgroundContext';
import { SyncBanner } from './components/SyncBanner';
import { initRemoteStorage } from './services/storage';
import { startPolling } from './services/remoteStore';

// Service Worker (Oflayn ishlash va tezkor kesh)
registerSW({
  immediate: true,
  onOfflineReady() {
    console.info('DevMaster Academy oflayn ishlashga tayyor!');
  },
});

// Avval markaziy ombordan (yoki oflayn nusxadan) ma'lumotni olamiz, keyin ilovani ochamiz
initRemoteStorage().finally(() => {
  startPolling();
  createRoot(document.getElementById('root')!).render(
    <ThemeProvider>
      <BackgroundProvider>
        <App />
        <SyncBanner />
      </BackgroundProvider>
    </ThemeProvider>
  );
});
