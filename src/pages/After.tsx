import { Link } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { getMe } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import styles from './After.module.css';

export default function After() {
  // só para o atalho do painel: se falhar, a tela segue normal
  const { data: me } = useLoad(getMe);
  return (
    <>
      <main className="tela centro com-nav">
        <img className={styles.foto} src="/img/fundo-principal.webp" alt="" width={664} height={680} />
        <h1>Obrigada por fazer parte!</h1>
        <p>A festa passou, as provas ficaram.</p>
        <Link className={`${styles.opcao} ${styles.tudo}`} to="/fotos?ver=todas">
          <b>Tudo junto e misturado</b>
          <small>antes e durante, em ordem aleatória</small>
        </Link>
        <Link className={`${styles.opcao} ${styles.feriado}`} to="/fotos?ver=evento">
          <b>Feriado nacional: aniversário do patrimônio público</b>
          <small>somente o dia do evento</small>
        </Link>
      </main>
      <BottomNav isAdmin={me?.isAdmin ?? false} />
    </>
  );
}
