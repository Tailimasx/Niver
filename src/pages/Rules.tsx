import { Loading, Trouble } from '../components/Notices';
import { getEvent, type EventContent } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import styles from './Rules.module.css';

export default function Rules() {
  const { data, error, retry } = useLoad<EventContent>(getEvent);
  if (error) return <Trouble message={error} onRetry={retry} />;
  if (!data) return <Loading />;

  const blocks = [['Permitido', data.allowed, styles.sim], ['Não permitido', data.forbidden, styles.nao]] as const;
  return (
    <main className="tela clara com-nav">
      <h1 className={styles.titulo}>Regulamento oficial da bagunça</h1>
      {blocks.map(([title, items, color]) => (
        <section key={title} className={`${styles.regra} ${color}`}>
          <h2>{title.toUpperCase()}</h2>
          <ul aria-label={title}>{items.map((item) => <li key={item}>{item}</li>)}</ul>
        </section>
      ))}
    </main>
  );
}
