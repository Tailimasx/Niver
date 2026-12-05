import useEmblaCarousel from 'embla-carousel-react';
import { useEffect } from 'react';
import type { Photo } from '../lib/api';
import styles from './Carousel.module.css';

const INTERVAL = 5000;

type Props = {
  photos: Photo[];
  index: number;
  playing: boolean;
  onIndex: (index: number) => void;
  onPlaying: (playing: boolean) => void;
};

/** Distância entre duas posições considerando que a fila dá a volta. */
const distance = (a: number, b: number, size: number) => Math.min(Math.abs(a - b), size - Math.abs(a - b));

export function Carousel({ photos, index, playing, onIndex, onPlaying }: Props) {
  const many = photos.length > 1;
  const [viewport, embla] = useEmblaCarousel({ loop: many });

  useEffect(() => {
    if (!embla) return;
    const sync = () => onIndex(embla.selectedScrollSnap());
    embla.on('select', sync);
    return () => { embla.off('select', sync); };
  }, [embla, onIndex]);

  // depende da posição para que cada foto, inclusive a escolhida à mão, tenha os 5 s inteiros
  useEffect(() => {
    if (!embla || !playing || !many) return;
    const timer = setInterval(() => embla.scrollNext(), INTERVAL);
    return () => clearInterval(timer);
  }, [embla, playing, many, index]);

  return (
    <section aria-roledescription="carrossel" aria-label="Fotos">
      <div
        className={styles.janela}
        ref={viewport}
        data-testid="carrossel"
        tabIndex={0}
        onPointerDown={() => onPlaying(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') embla?.scrollNext();
          if (e.key === 'ArrowLeft') embla?.scrollPrev();
        }}
      >
        <div className={`${styles.trilho} ${photos.length > 2 ? styles.espiando : ''}`}>
          {photos.map((photo, i) => (
            <div key={photo.id} className={styles.slide} data-slide aria-hidden={i !== index}>
              {distance(i, index, photos.length) <= 1 && <img src={photo.url} alt={photo.caption || `Foto de ${photo.author.name}`} draggable={false} />}
            </div>
          ))}
        </div>
      </div>
      {many && (
        <div className={styles.controles}>
          <button type="button" aria-label="Foto anterior" onClick={() => embla?.scrollPrev()}>‹</button>
          <button type="button" aria-label={playing ? 'Pausar' : 'Retomar'} onClick={() => onPlaying(!playing)}>{playing ? '❚❚' : '▶︎'}</button>
          <span data-testid="posicao">{index + 1} de {photos.length}</span>
          <button type="button" aria-label="Próxima foto" onClick={() => embla?.scrollNext()}>›</button>
        </div>
      )}
    </section>
  );
}
