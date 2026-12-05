export function Loading() {
  return <main className="tela centro"><p role="status">Carregando...</p></main>;
}

export function NeedLink() {
  return (
    <main className="tela centro">
      <img src="/favicon.svg" alt="" width={96} height={96} />
      <h1>Essa festa é só para quem tem o link</h1>
      <p>Abra o link do convite que você recebeu no WhatsApp.</p>
    </main>
  );
}

export function Trouble({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="tela centro">
      <h1>Ops, deu ruim</h1>
      <p role="alert">{message}</p>
      <button className="botao" onClick={onRetry}>Tentar de novo</button>
    </main>
  );
}
