import { useCallback, useEffect, useState } from 'react';

/** Carrega dados ao abrir a tela; `load` precisa ser uma função estável. */
export function useLoad<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error?: string }>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    load().then(
      (data) => { if (active) setState({ data }); },
      (e: Error) => { if (active) setState({ error: e.message }); },
    );
    return () => { active = false; };
  }, [load, attempt]);

  const retry = useCallback(() => {
    setState({});
    setAttempt((n) => n + 1);
  }, []);

  /** Busca de novo sem apagar o que já está na tela. */
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  return { ...state, retry, reload };
}
