import styles from './Reactions.module.css';

// desenhos 3D do Fluent Emoji (licença em public/emoji/LICENSE.txt), iguais em todos os aparelhos
const EMOJIS = [['😂', 'joy'], ['❤️', 'heart'], ['🔥', 'fire'], ['🥰', 'love'], ['😢', 'cry'], ['🤣', 'rofl']] as const;

export function Reactions({ counts, mine, onToggle }: { counts: Record<string, number>; mine: string[]; onToggle: (emoji: string) => void }) {
  return (
    <div className={styles.fila} role="group" aria-label="Reações">
      {EMOJIS.map(([emoji, file]) => (
        <button key={emoji} type="button" aria-label={`${emoji} ${counts[emoji] ?? 0}`} aria-pressed={mine.includes(emoji)} onClick={() => onToggle(emoji)}>
          <img src={`/emoji/${file}.png`} alt={emoji} width={28} height={28} />
          {counts[emoji] ? <span>{counts[emoji]}</span> : null}
        </button>
      ))}
    </div>
  );
}
