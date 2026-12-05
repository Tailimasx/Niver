import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loading, Trouble } from '../../components/Notices';
import { listGuests, newInviteLink, newReturnLink, removeGuest, setBlocked, signOut, type AdminGuest } from '../../lib/adminApi';
import { avatarUrl } from '../../lib/avatars';
import { useLoad } from '../../lib/useLoad';
import styles from './Admin.module.css';
import LinkBox from './LinkBox';

const ANSWER = { sim: 'Confirmou', talvez: 'Vai pensar', nao: 'Não vai' } as const;

export default function Guests({ onSignOut }: { onSignOut: () => void }) {
  const { data, error, retry, reload } = useLoad<AdminGuest[]>(listGuests);
  const [link, setLink] = useState<{ title: string; url: string }>();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  if (error) return <Trouble message={error} onRetry={retry} />;
  if (!data) return <Loading />;

  async function act(question: string | null, work: () => Promise<void>) {
    if (question && !window.confirm(question)) return;
    setProblem('');
    setBusy(true);
    try {
      await work();
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const count = (choice: AdminGuest['choice']) => data.filter((g) => g.choice === choice).length;
  const totals = [
    [data.length, 'convidados'],
    [count('sim'), 'confirmados'],
    [count('talvez'), 'vão pensar'],
    [count('nao'), 'não vão'],
    [count(null), 'sem resposta'],
  ] as const;

  return (
    <main className={`tela clara ${styles.painel}`}>
      <header className={styles.topo}>
        <img className={styles.avatar} src="/img/avatar-0.webp" alt="" width={64} height={64} />
        <h1>Meu painel</h1>
        <Link to="/convite">Ver o site</Link>
        <button type="button" className={styles.acao} onClick={() => act(null, async () => { await signOut(); onSignOut(); })}>Sair</button>
      </header>

      <ul className={styles.totais} aria-label="Totais">
        {totals.map(([n, label]) => <li key={label}><b>{n}</b>{label}</li>)}
      </ul>

      <button
        type="button"
        className="botao cereja"
        disabled={busy}
        onClick={() => act(
          'Gerar um link novo? O link antigo para de funcionar para quem ainda não entrou.',
          async () => setLink({ title: 'Novo link do convite (guarde agora, ele não aparece de novo)', url: await newInviteLink() }),
        )}
      >
        Gerar novo link do convite
      </button>

      {problem && <p className="erro" role="alert">{problem}</p>}
      {link && <LinkBox key={link.url} {...link} onClose={() => setLink(undefined)} />}

      {data.length === 0 && <p>Ninguém entrou ainda.</p>}
      <ul className={styles.lista}>
        {data.map((g) => (
          <li key={g.id} className={g.blocked ? styles.bloqueado : ''}>
            <img src={avatarUrl(g.avatar)} alt="" width={52} height={52} />
            <div>
              <h2>{g.name}</h2>
              <p>{g.email}</p>
              <p className={styles.marcas}>
                <span>{g.choice ? ANSWER[g.choice] : 'Sem resposta'}</span>
                {g.duplicateEmail && <span className={styles.alerta}>E-mail repetido</span>}
                {g.blocked && <span className={styles.alerta}>Bloqueado</span>}
              </p>
            </div>
            <div className={styles.acoes}>
              <button type="button" className={styles.acao} disabled={busy} onClick={() => act(
                `Gerar um novo link de volta para ${g.name}? O anterior para de funcionar.`,
                async () => setLink({ title: `Link de volta de ${g.name}`, url: await newReturnLink(g.id) }),
              )}>Novo link de volta</button>
              <button type="button" className={styles.acao} disabled={busy} onClick={() => act(
                g.blocked ? null : `Bloquear ${g.name}? A pessoa deixa de ver o convite e as fotos.`,
                async () => { await setBlocked(g.id, !g.blocked); reload(); },
              )}>{g.blocked ? 'Desbloquear' : 'Bloquear'}</button>
              <button type="button" className={`${styles.acao} ${styles.perigo}`} disabled={busy} onClick={() => act(
                `Remover ${g.name}? Resposta, fotos e reações são apagadas e não voltam.`,
                async () => { await removeGuest(g.id); reload(); },
              )}>Remover</button>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
