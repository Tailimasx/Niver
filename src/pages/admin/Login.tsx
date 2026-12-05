import { useEffect, useState, type FormEvent } from 'react';
import { signIn, signOut, startEnroll, verifyCode, type AdminStatus, type Enrollment } from '../../lib/adminApi';
import styles from './Admin.module.css';

export default function Login({ step, onDone }: { step: Exclude<AdminStatus, 'admin'>; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [enrollment, setEnrollment] = useState<Enrollment>();
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (step !== 'enroll') return;
    let active = true;
    startEnroll().then(
      (data) => { if (active) setEnrollment(data); },
      (e: Error) => { if (active) setError(e.message); },
    );
    return () => { active = false; };
  }, [step]);

  async function run(event: FormEvent, work: () => Promise<void>) {
    event.preventDefault();
    setError('');
    setSending(true);
    try {
      await work();
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setSending(false);
    }
  }

  return (
    <main className="tela verde centro">
      <img className={styles.avatar} src="/img/avatar-0.webp" alt="" width={96} height={96} />
      <h1>Meu painel</h1>
      {step === 'login' ? (
        <form className={styles.acesso} onSubmit={(e) => run(e, () => signIn(email.trim(), password))}>
          <label className="campo">E-mail
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
          </label>
          <label className="campo">Senha
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          {error && <p className="erro" role="alert">{error}</p>}
          <button className="botao" type="submit" disabled={sending}>Entrar</button>
        </form>
      ) : (
        <form className={styles.acesso} onSubmit={(e) => run(e, () => verifyCode(code, enrollment?.factorId))}>
          {step === 'enroll' && (enrollment ? (
            <>
              <p>Primeiro acesso: leia o QR code com um aplicativo autenticador (Google Authenticator, por exemplo).</p>
              <img className={styles.qr} src={enrollment.qr} alt="QR code do autenticador" width={200} height={200} />
              <p className="miudo">Se estiver no próprio celular, digite esta chave no aplicativo:</p>
              <p className={styles.segredo}>{enrollment.secret}</p>
            </>
          ) : <p role="status">Preparando...</p>)}
          <label className="campo">Código de 6 dígitos
            <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
          </label>
          {error && <p className="erro" role="alert">{error}</p>}
          <button className="botao" type="submit" disabled={sending || code.length !== 6 || (step === 'enroll' && !enrollment)}>Confirmar código</button>
          <button className="botao contorno" type="button" onClick={() => signOut().then(onDone, (e: Error) => setError(e.message))}>Sair</button>
        </form>
      )}
    </main>
  );
}
