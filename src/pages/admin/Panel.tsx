import { useState } from 'react';
import { Link } from 'react-router-dom';
import { signOut } from '../../lib/adminApi';
import styles from './Admin.module.css';
import Guests from './Guests';
import Photos from './Photos';

export default function Panel({ onSignOut }: { onSignOut: () => void }) {
  const [tab, setTab] = useState<'Convidados' | 'Fotos'>('Convidados');
  const [problem, setProblem] = useState('');
  return (
    <main className={`tela clara ${styles.painel}`}>
      <header className={styles.topo}>
        <img className={styles.avatar} src="/img/avatar-0.webp" alt="" width={64} height={64} />
        <h1>Meu painel</h1>
        <Link to="/convite">Ver o site</Link>
        <button type="button" className={styles.acao} onClick={() => signOut().then(onSignOut, (e: Error) => setProblem(e.message))}>Sair</button>
      </header>
      {problem && <p className="erro" role="alert">{problem}</p>}
      <div className={styles.abas} role="tablist">
        {(['Convidados', 'Fotos'] as const).map((name) => (
          <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => setTab(name)}>{name}</button>
        ))}
      </div>
      {tab === 'Convidados' ? <Guests /> : <Photos />}
    </main>
  );
}
