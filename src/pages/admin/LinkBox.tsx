import { useState } from 'react';
import styles from './Admin.module.css';

export default function LinkBox({ title, url, onClose }: { title: string; url: string; onClose: () => void }) {
  const [copy, setCopy] = useState<'nao' | 'sim' | 'falhou'>('nao');
  return (
    <section className={styles.caixa} aria-label={title}>
      <p><b>{title}</b></p>
      <p className={styles.segredo}>{url}</p>
      <div className={styles.acoes}>
        <button type="button" className={styles.acao} onClick={() => navigator.clipboard.writeText(url).then(() => setCopy('sim'), () => setCopy('falhou'))}>
          {copy === 'sim' ? 'Link copiado!' : 'Copiar link'}
        </button>
        <button type="button" className={styles.acao} onClick={onClose}>Fechar</button>
      </div>
      {copy === 'falhou' && <p role="alert">Não deu para copiar sozinho. Segure o dedo no link para copiar.</p>}
    </section>
  );
}
