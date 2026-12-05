import { daysUntilParty } from '../lib/phase';
import styles from './Countdown.module.css';

export function Countdown({ now = new Date() }: { now?: Date }) {
  const days = daysUntilParty(now);
  if (days < 0) return null;
  return <p className={styles.contagem}>{days === 0 ? 'É hoje!' : days === 1 ? 'Falta 1 dia' : `Faltam ${days} dias`}</p>;
}
