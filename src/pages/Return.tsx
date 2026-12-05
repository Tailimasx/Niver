import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Loading, Trouble } from '../components/Notices';
import { claimReturn } from '../lib/api';
import { fromHash } from '../lib/inviteKey';

export default function Return() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const token = fromHash(hash, 't');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token) return;
    let active = true;
    claimReturn(token).then(
      // o replace tira o código do histórico do navegador
      () => { if (active) navigate('/convite', { replace: true }); },
      (e: Error) => { if (active) setError(e.message); },
    );
    return () => { active = false; };
  }, [token, navigate, attempt]);

  const retry = useCallback(() => {
    setError('');
    setAttempt((n) => n + 1);
  }, []);

  if (!token) {
    return (
      <main className="tela centro">
        <h1>Quase lá</h1>
        <p>Esse link está incompleto. Abra de novo o link de volta que você guardou.</p>
      </main>
    );
  }
  if (error) return <Trouble message={error} onRetry={retry} />;
  return <Loading />;
}
