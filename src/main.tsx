import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { installVitePreloadErrorRecovery } from './utils/chunkReloadRecovery';
import { installNativeRuntimeSupport } from './utils/nativeRuntime';
import './index.css';

installVitePreloadErrorRecovery();
installNativeRuntimeSupport();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
