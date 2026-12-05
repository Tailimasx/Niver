import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { uploadPhoto, type Category } from '../lib/api';
import { prepareImage, validateFile, type PreparedImage } from '../lib/image';
import { getPhase } from '../lib/phase';
import styles from './Upload.module.css';

type Step = 'escolher' | 'preparando' | 'editar' | 'confirmar' | 'pronto';

export default function Upload() {
  const [step, setStep] = useState<Step>('escolher');
  const [image, setImage] = useState<PreparedImage>();
  const [preview, setPreview] = useState('');
  const [caption, setCaption] = useState('');
  const [category, setCategory] = useState<Category>('evento');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  // antes de 12/12 o servidor marca tudo como "antes do evento"
  const asksCategory = getPhase(new Date()) !== 'antes';

  useEffect(() => {
    if (!image) return;
    const url = URL.createObjectURL(image.full);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    input.value = ''; // permite escolher o mesmo arquivo de novo
    if (!file) return;
    const problem = validateFile(file);
    setError(problem ?? '');
    if (problem) return;
    const back = image ? 'editar' : 'escolher';
    setStep('preparando');
    try {
      setImage(await prepareImage(file));
      setStep('editar');
    } catch (e) {
      setError((e as Error).message);
      setStep(back);
    }
  }

  function review(event: FormEvent) {
    event.preventDefault();
    setError('');
    setStep('confirmar');
  }

  async function publish() {
    if (!image || busy.current) return;
    busy.current = true;
    setSending(true);
    try {
      await uploadPhoto({ ...image, caption: caption.trim(), category: asksCategory ? category : 'antes' });
      setStep('pronto');
      window.scrollTo(0, 0);
    } catch (e) {
      setError((e as Error).message);
      setStep('editar');
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  function again() {
    setImage(undefined);
    setCaption('');
    setError('');
    setStep('escolher');
  }

  if (step === 'pronto') {
    return (
      <main className="tela verde centro com-nav">
        <h1>Foto no ar!</h1>
        <p>Mais uma prova eternizada.</p>
        <Link className="botao" to="/fotos">Ver as fotos</Link>
        <button className="botao contorno" type="button" onClick={again}>Enviar outra</button>
      </main>
    );
  }

  const chooser = (label: string, className: string) => (
    <label className={className}>
      {label}
      <input className={styles.arquivo} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} disabled={step === 'preparando'} />
    </label>
  );

  return (
    <main className="tela clara com-nav">
      <h1>Nova lembrança</h1>
      {error && <p className="erro" role="alert">{error}</p>}
      {step === 'preparando' && <p role="status">Preparando a foto...</p>}
      {!image ? (
        <div className={styles.vazio}>
          {chooser('Escolher uma foto', 'botao cereja')}
          <p className="miudo">JPG, PNG ou WebP até 10 MB</p>
        </div>
      ) : (
        <form onSubmit={review}>
          <img className={styles.previa} src={preview} alt="Pré-visualização" width={image.width} height={image.height} />
          <label className="campo">
            <span>Legenda <small>(opcional)</small></span>
            <textarea className={styles.legenda} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={250} rows={3} />
            <small className={styles.contador}>{caption.length}/250</small>
          </label>
          {asksCategory && (
            <fieldset className={styles.categoria}>
              <legend>É do rolê ou lembrança antiga?</legend>
              {([['evento', 'Do rolê'], ['antes', 'Lembrança antiga']] as const).map(([value, label]) => (
                <label key={value}>
                  <input type="radio" name="categoria" checked={category === value} onChange={() => setCategory(value)} />
                  {label}
                </label>
              ))}
            </fieldset>
          )}
          <button className="botao cereja" type="submit">Revisar e publicar</button>
          {chooser('Trocar foto', 'botao contorno')}
        </form>
      )}
      {step === 'confirmar' && (
        <div className={styles.fundo}>
          <div className={styles.folha} role="dialog" aria-modal="true" aria-labelledby="confirmar">
            <h2 id="confirmar">Publicar essa foto?</h2>
            <p>Todos os convidados vão poder ver e reagir.</p>
            <button className="botao cereja" type="button" onClick={publish} disabled={sending}>{sending ? 'Enviando...' : 'Publicar'}</button>
            <button className="botao contorno" type="button" onClick={() => setStep('editar')} disabled={sending}>Voltar</button>
          </div>
        </div>
      )}
    </main>
  );
}
