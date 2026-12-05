import { useRef, useState, type FormEvent } from 'react';
import { setRsvp, type Choice } from '../lib/api';
import styles from './Rsvp.module.css';

export const CHOICES: [Choice, string][] = [
  ['sim', 'Presença confirmada'],
  ['talvez', 'Vou pensar'],
  ['nao', 'Não vou (odeio alegria e filhotes)'],
];

export default function Rsvp({ saved, onSaved }: { saved: Choice | null; onSaved: (choice: Choice) => void }) {
  const [choice, setChoice] = useState(saved);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!choice || busy.current) return;
    busy.current = true;
    setSending(true);
    setError('');
    try {
      await setRsvp(choice);
      onSaved(choice);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <form className={styles.marque} onSubmit={submit}>
      <fieldset>
        <legend>MARQUE SE:</legend>
        {CHOICES.map(([value, label]) => (
          <label key={value} className={styles.opcao}>
            <input type="radio" name="resposta" checked={choice === value} onChange={() => setChoice(value)} />
            {label}
          </label>
        ))}
      </fieldset>
      {error && <p className="erro" role="alert">{error}</p>}
      <button className="botao" type="submit" disabled={!choice || sending}>{sending ? 'Salvando...' : 'Confirmar resposta'}</button>
      <p className="miudo" role="status">{saved && saved === choice ? 'Resposta salva ✓ Dá pra mudar quando quiser.' : 'Dá pra mudar depois.'}</p>
    </form>
  );
}
