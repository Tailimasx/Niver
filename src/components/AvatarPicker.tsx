import { AVATAR_ORDER, avatarUrl } from '../lib/avatars';
import styles from './AvatarPicker.module.css';

export function AvatarPicker({ value, onChange }: { value: number | null; onChange: (id: number) => void }) {
  return (
    <fieldset className={styles.grade}>
      <legend>Escolha seu avatar</legend>
      {AVATAR_ORDER.map((id) => (
        <label key={id} className={styles.opcao}>
          <input type="radio" name="avatar" aria-label={`Avatar ${id}`} checked={value === id} onChange={() => onChange(id)} />
          <img src={avatarUrl(id)} alt="" width={384} height={384} />
        </label>
      ))}
    </fieldset>
  );
}
