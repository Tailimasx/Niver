import { useRef, useState, type FormEvent } from 'react';
import { AvatarPicker } from '../components/AvatarPicker';
import { Loading, NeedLink, Trouble } from '../components/Notices';
import { register } from '../lib/api';
import { clearKey } from '../lib/inviteKey';
import { useEntry } from '../lib/useEntry';
import ReturnLink from './ReturnLink';

// o mesmo formato que o banco aceita
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default function Identify() {
  const { entry, retry } = useEntry();
  const [avatar, setAvatar] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const busy = useRef(false);

  if (done && avatar !== null) return <ReturnLink name={name.trim()} avatar={avatar} link={done} />;
  if (entry.status === 'carregando' || entry.status === 'dentro') return <Loading />;
  if (entry.status === 'sem-link') return <NeedLink />;
  if (entry.status === 'erro') return <Trouble message={entry.message} onRetry={retry} />;
  const { key } = entry;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const problem =
      avatar === null ? 'Escolha um avatar.'
      : !cleanName ? 'Escreva seu nome.'
      : !EMAIL.test(cleanEmail) || cleanEmail.length > 254 ? 'Escreva um e-mail válido, tipo nome@exemplo.com.'
      : '';
    setError(problem);
    if (problem || avatar === null) return;
    busy.current = true;
    setSending(true);
    try {
      const { returnLink } = await register(key, cleanName, cleanEmail, avatar);
      clearKey();
      setDone(returnLink);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <main className="tela verde">
      <h1>Quem é você nesse rolê?</h1>
      <form noValidate onSubmit={submit}>
        <AvatarPicker value={avatar} onChange={setAvatar} />
        <label className="campo">
          Seu nome
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="nickname" />
        </label>
        <label className="campo">
          <span>E-mail <small>(só a aniversariante vê)</small></span>
          <input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" />
        </label>
        {error && <p className="erro" role="alert">{error}</p>}
        <button className="botao" type="submit" disabled={sending}>{sending ? 'Entrando...' : 'Entrar na festa'}</button>
      </form>
    </main>
  );
}
