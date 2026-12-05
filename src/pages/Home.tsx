import { Link, useLocation } from 'react-router-dom';
import { Loading, NeedLink, Trouble } from '../components/Notices';
import { getPhase } from '../lib/phase';
import { useEntry } from '../lib/useEntry';
import After from './After';
import styles from './Home.module.css';

export default function Home() {
  const { entry, retry } = useEntry(getPhase(new Date()) === 'depois');
  const { hash } = useLocation();
  if (entry.status === 'carregando') return <Loading />;
  if (entry.status === 'dentro') return <After />;
  if (entry.status === 'sem-link') return <NeedLink />;
  if (entry.status === 'erro') return <Trouble message={entry.message} onRetry={retry} />;

  return (
    <main className={`tela ${styles.home}`}>
      <div className={styles.titulo}>
        <p className={styles.chamada}>psiu... chegou uma coisa pra você</p>
        <h1>Tem festa e você tá na mira</h1>
      </div>
      <img className={styles.foto} src="/img/fundo-principal.webp" alt="Gatinho de chapéu de aniversário jogando confetes" width={664} height={680} />
      <div className={styles.acao}>
        <Link className="botao" to={`/entrar${hash}`}>Abrir meu convite</Link>
        <p className="miudo">leva menos de 1 minuto</p>
      </div>
    </main>
  );
}
