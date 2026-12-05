import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArchTitle } from '../components/ArchTitle';
import { Countdown } from '../components/Countdown';
import { Loading, Trouble } from '../components/Notices';
import { getEvent, getMyRsvp, type Choice, type EventContent } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import styles from './Invite.module.css';
import MemoryCall from './MemoryCall';
import Rsvp from './Rsvp';

const load = () => Promise.all([getEvent(), getMyRsvp()]);

export default function Invite() {
  const { data, error, retry } = useLoad<[EventContent, Choice | null]>(load);
  const [saved, setSaved] = useState<Choice | null>(null);
  const [calling, setCalling] = useState(false);
  const navigate = useNavigate();

  if (error) return <Trouble message={error} onRetry={retry} />;
  if (!data) return <Loading />;
  const [event, initial] = data;
  const answer = saved ?? initial;

  const skip = () => {
    window.scrollTo(0, 0);
    navigate('/fotos');
  };

  if (calling && answer) return <MemoryCall choice={answer} onSkip={skip} />;

  return (
    <main className={`tela verde com-nav ${styles.convite}`} data-testid="pagina-convite">
      <section>
        <Countdown />
        <div className={styles.cartaz}>
          <ArchTitle text="MEU PRESENTE É SUA PRESENÇA!" />
          <div className={styles.moldura}>
            <img src="/img/imagem-convite.webp" alt="Cachorros comemorando com balões no gramado" width={639} height={710} />
          </div>
          <div className={styles.quadro}>
            {event.infoLines.map((line, i) => <p key={i}>{line}</p>)}
          </div>
        </div>
      </section>
      <Rsvp saved={answer} onSaved={(choice) => { setSaved(choice); setCalling(true); window.scrollTo(0, 0); }} />
    </main>
  );
}
