import { Link } from 'react-router-dom';
import { avatarUrl } from '../lib/avatars';
import type { Choice } from '../lib/api';
import styles from './MemoryCall.module.css';

const NOTED: Record<Choice, string> = {
  sim: '✓ Presença confirmada',
  talvez: '✓ Anotado: vou pensar',
  nao: '✓ Anotado: não vou',
};

export default function MemoryCall({ choice, onSkip }: { choice: Choice; onSkip: () => void }) {
  return (
    <main className={`tela verde centro com-nav ${styles.chamada}`}>
      <p className={styles.chip}>{NOTED[choice]}</p>
      <div className={styles.polaroides} aria-hidden="true">
        <img src={avatarUrl(10)} alt="" />
        <img src={avatarUrl(7)} alt="" />
      </div>
      <h2>Agora que você já decidiu... me ajuda aqui a eternizar umas lembranças?</h2>
      <p>Fotos comigo, com a galera ou qualquer coisa que te lembre de mim.</p>
      <Link className="botao" to="/enviar">Enviar uma foto</Link>
      <button className="botao contorno" type="button" onClick={onSkip}>Agora não</button>
    </main>
  );
}
