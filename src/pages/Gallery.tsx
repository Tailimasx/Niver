import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { Carousel } from '../components/Carousel';
import { Comments } from '../components/Comments';
import { Trouble } from '../components/Notices';
import { Reactions } from '../components/Reactions';
import { deletePhoto, listPhotos, setReaction, type Category, type Guest, type Photo } from '../lib/api';
import { avatarUrl } from '../lib/avatars';
import { getPhase } from '../lib/phase';
import { shuffleForVisit } from '../lib/shuffle';
import { useLoad } from '../lib/useLoad';
import styles from './Gallery.module.css';

type View = Category | 'todas';
const LABELS: Record<View, string> = { todas: 'Tudo', antes: 'Antes do evento', evento: 'Dia do evento' };

export default function Gallery() {
  const phase = getPhase(new Date());
  const views: View[] = phase === 'depois' ? ['todas', 'evento', 'antes'] : ['antes', 'evento'];
  const [params, setParams] = useSearchParams();
  const asked = params.get('ver') as View | null;
  const view: View = asked && views.includes(asked) ? asked : phase === 'festa' ? 'evento' : views[0];
  // as fotos do dia só abrem em 12/12
  const soon = phase === 'antes' && view === 'evento';

  return (
    <main className={`tela escura com-nav ${styles.galeria}`}>
      <header className={styles.topo}>
        <div className={styles.abas} role="tablist">
          {views.map((v) => (
            <button key={v} type="button" role="tab" aria-selected={v === view} onClick={() => setParams({ ver: v }, { replace: true })}>{LABELS[v]}</button>
          ))}
        </div>
        {!soon && <Link className={styles.enviar} to="/enviar" aria-label="Enviar foto">+</Link>}
      </header>
      {soon ? (
        <div className={styles.aviso}>
          <h1>Disponível em breve</h1>
          <p>As fotos do dia do evento abrem em 12/12.</p>
        </div>
      ) : <PhotoSet key={view} view={view} />}
    </main>
  );
}

function PhotoSet({ view }: { view: View }) {
  const load = useCallback(() => listPhotos(view).then((list) => (view === 'todas' ? shuffleForVisit(list) : list)), [view]);
  const { data, error, retry } = useLoad<Photo[]>(load);
  if (error) return <Trouble message={error} onRetry={retry} />;
  if (!data) return <p role="status" className={styles.aviso}>Carregando as fotos...</p>;
  return <Album initial={data} />;
}

function Album({ initial }: { initial: Photo[] }) {
  const me = useOutletContext<Guest>();
  const [photos, setPhotos] = useState(initial);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [problem, setProblem] = useState('');
  const [talking, setTalking] = useState(false);
  const wasPlaying = useRef(false);
  const pending = useRef(new Set<string>());

  useEffect(() => setProblem(''), [index]);

  const photo = photos[Math.min(index, photos.length - 1)];

  if (!photo) {
    return (
      <div className={styles.aviso}>
        <h1>Ainda não tem foto aqui</h1>
        <p>Seja a primeira pessoa a deixar uma lembrança.</p>
        <Link className="botao" to="/enviar">Enviar uma foto</Link>
      </div>
    );
  }

  const mark = (id: string, emoji: string, on: boolean) =>
    setPhotos((list) => list.map((p) => (p.id !== id || p.mine.includes(emoji) === on ? p : {
      ...p,
      mine: on ? [...p.mine, emoji] : p.mine.filter((e) => e !== emoji),
      counts: { ...p.counts, [emoji]: (p.counts[emoji] ?? 0) + (on ? 1 : -1) },
    })));

  async function toggle(emoji: string) {
    setPlaying(false);
    const { id } = photo;
    const request = `${id} ${emoji}`;
    if (pending.current.has(request)) return;
    pending.current.add(request);
    const on = !photo.mine.includes(emoji);
    setProblem('');
    mark(id, emoji, on);
    try {
      await setReaction(id, emoji, on);
    } catch (e) {
      mark(id, emoji, !on);
      setProblem((e as Error).message);
    } finally {
      pending.current.delete(request);
    }
  }

  async function remove() {
    setPlaying(false);
    const { id } = photo;
    if (!window.confirm('Excluir essa foto? Ela não volta.')) return;
    try {
      await deletePhoto(id);
      setPhotos((list) => list.filter((p) => p.id !== id));
      setIndex(0);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }

  return (
    <>
      <div className={styles.fundo} aria-hidden="true">
        {photos.map((p, i) => Math.abs(i - index) <= 1 && (
          <div key={p.id} className={i === index ? styles.atual : ''} style={{ backgroundImage: `url("${p.thumbUrl}")` }} />
        ))}
      </div>
      {/* a chave recomeça o carrossel quando uma foto é excluída */}
      <Carousel key={photos.length} photos={photos} index={index} playing={playing} onIndex={setIndex} onPlaying={setPlaying} />
      <div className={styles.autoria} data-testid="autoria">
        <img src={avatarUrl(photo.author.avatar)} alt="" width={38} height={38} />
        <div>
          <b>{photo.author.name}</b>
          {photo.caption && <p>{photo.caption}</p>}
        </div>
      </div>
      <Reactions counts={photo.counts} mine={photo.mine} onToggle={toggle} />
      <button type="button" className={styles.comentar} onClick={() => { wasPlaying.current = playing; setPlaying(false); setTalking(true); }}>
        💬 <span>{photo.comments ? `${photo.comments} ${photo.comments === 1 ? 'comentário' : 'comentários'}` : 'Comentar'}</span>
      </button>
      {talking && (
        <Comments
          photoId={photo.id}
          me={me}
          onCount={(n) => setPhotos((list) => list.map((p) => (p.id === photo.id ? { ...p, comments: n } : p)))}
          onClose={() => { setTalking(false); setPlaying(wasPlaying.current); }}
        />
      )}
      {problem && <p className="erro" role="alert">{problem}</p>}
      {photo.author.id === me.id && <button type="button" className={styles.excluir} onClick={remove}>Excluir minha foto</button>}
    </>
  );
}
