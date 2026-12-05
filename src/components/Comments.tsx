import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { addComment, deleteComment, listComments, type Comment, type Guest } from '../lib/api';
import { avatarUrl } from '../lib/avatars';
import styles from './Comments.module.css';

type Props = { photoId: string; me: Guest; onCount: (n: number) => void; onClose: () => void };

/** Painel que sobe por baixo com os comentários da foto atual. */
export function Comments({ photoId, me, onCount, onClose }: Props) {
  const [list, setList] = useState<Comment[]>();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    listComments(photoId).then(
      (data) => { if (active) { setList(data); onCount(data.length); } },
      (e: Error) => { if (active) setProblem(e.message); },
    );
    return () => { active = false; };
    // onCount muda a cada render da galeria; recarregar só quando a foto muda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoId]);

  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  // enquanto o painel está aberto, o resto da página não recebe toque, foco nem rolagem
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const page = [...document.body.children].filter((el) => !el.contains(layer.current));
    page.forEach((el) => el.setAttribute('inert', ''));
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    heading.current?.focus();
    return () => {
      page.forEach((el) => el.removeAttribute('inert'));
      document.body.style.overflow = scroll;
      opener?.focus();
    };
  }, []);

  // atualização em cima do estado mais recente: envio e exclusão ao mesmo tempo não se atropelam
  const update = (change: (list: Comment[]) => Comment[]) =>
    setList((current) => {
      const next = change(current ?? []);
      onCount(next.length);
      return next;
    });

  async function send(event: FormEvent) {
    event.preventDefault();
    const body = text.trim();
    if (!body || busy.current) return;
    busy.current = true;
    setSending(true);
    setProblem('');
    try {
      const added = await addComment(photoId, body, { id: me.id, name: me.name, avatar: me.avatar });
      update((current) => [...current, added]);
      setText('');
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm('Excluir esse comentário?')) return;
    setProblem('');
    try {
      await deleteComment(id);
      update((current) => current.filter((c) => c.id !== id));
    } catch (e) {
      setProblem((e as Error).message);
    }
  }

  // fora da galeria: lá dentro as regras de posição prenderiam o painel no fim da página
  return createPortal(
    <div ref={layer} className={styles.fundo} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className={styles.folha} role="dialog" aria-modal="true" aria-labelledby="titulo-comentarios">
        <header className={styles.topo}>
          <h2 id="titulo-comentarios" ref={heading} tabIndex={-1}>Comentários</h2>
          <button type="button" className={styles.fechar} aria-label="Fechar comentários" onClick={onClose}>✕</button>
        </header>
        {!list && !problem && <p role="status">Carregando...</p>}
        {list && list.length === 0 && <p className={styles.vazio}>Ninguém comentou ainda. Seja a primeira pessoa!</p>}
        {list && list.length > 0 && (
          <ul className={styles.lista}>
            {list.map((c) => (
              <li key={c.id}>
                <img src={avatarUrl(c.author.avatar)} alt="" width={34} height={34} />
                <div>
                  <b>{c.author.id === me.id ? 'Você' : c.author.name}</b>
                  <p>{c.body}</p>
                </div>
                {(c.author.id === me.id || me.isAdmin) && (
                  <button type="button" className={styles.excluir} aria-label="Excluir comentário" onClick={() => remove(c.id)}>Excluir</button>
                )}
              </li>
            ))}
          </ul>
        )}
        {problem && <p className="erro" role="alert">{problem}</p>}
        <form className={styles.escrever} onSubmit={send}>
          <textarea
            aria-label="Escreva um comentário"
            placeholder="Escreva um comentário..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={200}
            rows={2}
          />
          <button type="submit" className="botao cereja" disabled={!text.trim() || sending}>{sending ? '...' : 'Enviar'}</button>
        </form>
      </section>
    </div>,
    document.body,
  );
}
