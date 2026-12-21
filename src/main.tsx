import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// APK/WebView do Arames: marca para ajustes de safe-area e tela cheia no celular.
if (/(AramesBrasilApp\/|; wv\b)/.test(navigator.userAgent)) {
  document.documentElement.classList.add('arames-app-mode');
}
const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Elemento #root não encontrado.');
}

createRoot(rootElement).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
