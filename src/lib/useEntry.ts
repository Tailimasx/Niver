import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { checkKey, getMe } from './api';
import { clearKey, fromHash, readKey, saveKey } from './inviteKey';

type Entry =
  | { status: 'carregando' }
  | { status: 'sem-link' }
  | { status: 'dentro' }
  | { status: 'liberado'; key: string }
  | { status: 'erro'; message: string };

/** Porta de entrada: quem já tem sessão vai ao convite; os demais precisam da chave do grupo. */
export function useEntry(stayWhenInside = false) {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [entry, setEntry] = useState<Entry>({ status: 'carregando' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const fromLink = fromHash(hash, 'k');
    // guarda a chave e a tira da barra de endereço; o efeito roda de novo já sem ela
    if (fromLink) {
      saveKey(fromLink);
      navigate({ hash: '' }, { replace: true });
      return;
    }
    let active = true;
    (async (): Promise<Entry> => {
      if (await getMe()) return { status: 'dentro' };
      const key = readKey();
      if (key && (await checkKey(key))) return { status: 'liberado', key };
      clearKey();
      return { status: 'sem-link' };
    })().then(
      (next) => {
        if (!active) return;
        if (next.status === 'dentro' && !stayWhenInside) navigate('/convite', { replace: true });
        else setEntry(next);
      },
      (error: Error) => { if (active) setEntry({ status: 'erro', message: error.message }); },
    );
    return () => { active = false; };
  }, [hash, navigate, attempt, stayWhenInside]);

  const retry = useCallback(() => {
    setEntry({ status: 'carregando' });
    setAttempt((n) => n + 1);
  }, []);

  return { entry, retry };
}
