import { Link } from 'react-router-dom';
import { Loading, Trouble } from '../components/Notices';
import { listPhotos, type Photo } from '../lib/api';
import { avatarUrl } from '../lib/avatars';
import { PLACES, topPhotos } from '../lib/ranking';
import { useLoad } from '../lib/useLoad';
import styles from './Ranking.module.css';

const MEDALS = ['ouro', 'prata', 'bronze'] as const;

const load = () => listPhotos('todas');

export default function Ranking() {
  const { data, error, retry } = useLoad<Photo[]>(load);
  if (error) return <Trouble message={error} onRetry={retry} />;
  if (!data) return <Loading />;
  const top = topPhotos(data);

  return (
    <main className="tela verde com-nav">
      <h1 className={styles.titulo}>Troféu da galera</h1>
      <p className={styles.sub}>As fotos com mais reações</p>
      <ol className={styles.lista} aria-label="Ranking">
        {Array.from({ length: PLACES }, (_, i) => {
          const item = top[i];
          return (
            <li key={item?.photo.id ?? i} className={item ? '' : styles.vaga}>
              {i < MEDALS.length ? <Trophy medal={MEDALS[i]} place={i + 1} /> : <b className={styles.numero}>{i + 1}º</b>}
              {item ? (
                <>
                  <img className={styles.foto} src={item.photo.thumbUrl} alt={item.photo.caption || `Foto de ${item.photo.author.name}`} />
                  <div className={styles.dados}>
                    <p className={styles.autor}>
                      <img src={avatarUrl(item.photo.author.avatar)} alt="" width={26} height={26} />
                      <b>{item.photo.author.name}</b>
                    </p>
                    <p>{item.total} {item.total === 1 ? 'reação' : 'reações'}</p>
                  </div>
                </>
              ) : <p>Vaga aberta</p>}
            </li>
          );
        })}
      </ol>
      {top.length < PLACES && (
        <div className={styles.convite}>
          <p>Envie uma foto, ganhe reações e entre no ranking!</p>
          <Link className="botao" to="/enviar">Enviar uma foto</Link>
        </div>
      )}
    </main>
  );
}

function Trophy({ medal, place }: { medal: (typeof MEDALS)[number]; place: number }) {
  return (
    <svg className={`${styles.trofeu} ${styles[medal]}`} viewBox="0 0 24 24" role="img" aria-label={`Troféu de ${medal}, ${place}º lugar`}>
      <path fill="currentColor" d="M7 2h10v2h4v3a5 5 0 0 1-4.4 5A6 6 0 0 1 13 14.9V18h3v2h1v2H7v-2h1v-2h3v-3.1A6 6 0 0 1 7.4 12 5 5 0 0 1 3 7V4h4V2Zm0 4H5v1a3 3 0 0 0 2 2.8V6Zm10 0v3.8A3 3 0 0 0 19 7V6h-2Z" />
    </svg>
  );
}
