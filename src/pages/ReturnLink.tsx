import { useState } from 'react';
import { Link } from 'react-router-dom';
import { avatarUrl } from '../lib/avatars';
import styles from './ReturnLink.module.css';

export default function ReturnLink({ name, avatar, link }: { name: string; avatar: number; link: string }) {
  const [copy, setCopy] = useState<'nao' | 'sim' | 'falhou'>('nao');
  const message = `Meu link de volta para a festa (não repassar): ${link}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopy('sim');
    } catch {
      setCopy('falhou');
    }
  }

  return (
    <main className="tela clara centro">
      <img className={styles.avatar} src={avatarUrl(avatar)} alt="" width={150} height={150} />
      <h1>Pronto, {name}!</h1>
      <p>Guarde seu link de volta. Ele recupera seu perfil se você trocar de celular. É só seu: não repasse.</p>
      <p className={styles.link}>{link}</p>
      <a className="botao verde" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
        Salvar no meu WhatsApp
      </a>
      <button className="botao contorno" type="button" onClick={copyLink}>{copy === 'sim' ? 'Link copiado!' : 'Copiar link'}</button>
      {copy === 'falhou' && <p role="alert">Não deu para copiar sozinho. Segure o dedo no link acima para copiar.</p>}
      <Link className="botao cereja" to="/convite">Ver o convite</Link>
    </main>
  );
}
