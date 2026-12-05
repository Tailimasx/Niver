import { useCallback, useState, type FormEvent } from 'react';
import { Loading, Trouble } from '../../components/Notices';
import { adminDeletePhoto, downloadZip, getStats, updatePhoto, type Stats } from '../../lib/adminApi';
import { listPhotos, type Category, type Photo } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import styles from './Admin.module.css';

const loadPhotos = () => listPhotos('todas');

export default function Photos() {
  const photos = useLoad<Photo[]>(loadPhotos);
  const stats = useLoad<Stats>(getStats);
  const [progress, setProgress] = useState('');
  const [problem, setProblem] = useState('');

  const reload = useCallback(() => { photos.reload(); stats.reload(); }, [photos.reload, stats.reload]);

  const error = photos.error ?? stats.error;
  if (error) return <Trouble message={error} onRetry={() => { photos.retry(); stats.retry(); }} />;
  if (!photos.data) return <Loading />;

  async function download() {
    setProblem('');
    setProgress('Preparando...');
    try {
      const blob = await downloadZip((done, total) => setProgress(`Baixando ${done} de ${total}...`));
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'fotos-da-festa.zip';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setProgress('');
    }
  }

  return (
    <>
      {stats.data && (
        <ul className={styles.totais} aria-label="Totais das fotos">
          <li><b>{stats.data.photos}</b>fotos</li>
          <li><b>{stats.data.reactions}</b>reações</li>
          <li><b>{(stats.data.bytes / 1_048_576).toFixed(1).replace('.', ',')} MB</b>de 1 GB usados</li>
        </ul>
      )}
      <button type="button" className="botao cereja" onClick={download} disabled={!!progress || !photos.data.length}>
        {progress || 'Baixar fotos (ZIP)'}
      </button>
      {problem && <p className="erro" role="alert">{problem}</p>}
      {!photos.data.length && <p>Nenhuma foto ainda.</p>}
      <ul className={styles.lista}>
        {photos.data.map((p) => <PhotoCard key={p.id} photo={p} onGone={reload} />)}
      </ul>
    </>
  );
}

function PhotoCard({ photo, onGone }: { photo: Photo; onGone: () => void }) {
  const [caption, setCaption] = useState(photo.caption);
  const [category, setCategory] = useState<Category>(photo.category);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const reactions = Object.values(photo.counts).reduce((a, b) => a + b, 0);

  async function run(work: () => Promise<void>, done: string) {
    setBusy(true);
    setNote('');
    try {
      await work();
      setNote(done);
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    run(() => updatePhoto(photo.id, { caption, category }), 'Salvo ✓');
  }

  function remove() {
    if (window.confirm(`Excluir essa foto de ${photo.author.name}? Ela não volta.`)) {
      run(async () => { await adminDeletePhoto(photo.id); onGone(); }, '');
    }
  }

  return (
    <li>
      <a href={photo.url} target="_blank" rel="noreferrer"><img className={styles.miniatura} src={photo.thumbUrl} alt="Abrir a foto" loading="lazy" /></a>
      <div>
        <h2>{photo.author.name}</h2>
        <p>{reactions === 1 ? '1 reação' : `${reactions} reações`}</p>
      </div>
      <form className={styles.edicao} onSubmit={save}>
        <label className="campo">Legenda
          <input value={caption} onChange={(e) => { setCaption(e.target.value); setNote(''); }} maxLength={250} />
        </label>
        <label className="campo">Categoria
          <select value={category} onChange={(e) => { setCategory(e.target.value as Category); setNote(''); }}>
            <option value="antes">Antes do evento</option>
            <option value="evento">Dia do evento</option>
          </select>
        </label>
        <div className={styles.acoes}>
          <button type="submit" className={styles.acao} disabled={busy}>Salvar</button>
          <button type="button" className={`${styles.acao} ${styles.perigo}`} disabled={busy} onClick={remove}>Excluir</button>
          {note && <p role="status">{note}</p>}
        </div>
      </form>
    </li>
  );
}
