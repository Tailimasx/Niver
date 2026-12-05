import { useId } from 'react';
import styles from './ArchTitle.module.css';

/** Frase em arco, desenhada em SVG para acompanhar a largura da foto. */
export function ArchTitle({ text }: { text: string }) {
  const path = useId();
  return (
    <h1 className={styles.arco} aria-label={text}>
      <svg viewBox="0 0 336 200" aria-hidden="true">
        <path id={path} d="M 17 175 C 25 0, 311 0, 319 175" fill="none" />
        <text>
          <textPath href={`#${path}`} startOffset="50%" textAnchor="middle" textLength="414" lengthAdjust="spacingAndGlyphs">{text}</textPath>
        </text>
      </svg>
    </h1>
  );
}
