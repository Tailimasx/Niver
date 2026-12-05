import '@fontsource/chewy';
import '@fontsource/nunito/500.css';
import '@fontsource/nunito/800.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/theme.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main style={{ textAlign: 'center', padding: '4rem 1.5rem' }}>
      <h1>Tem festa e você tá na mira</h1>
      <img src="/img/fundo-principal.webp" alt="Gatinho de chapéu de aniversário jogando confetes" width={664} height={680} style={{ height: 'auto' }} />
    </main>
  </StrictMode>,
);
