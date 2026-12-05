import { NavLink } from 'react-router-dom';
import styles from './BottomNav.module.css';

const PAGES = [['/convite', 'Convite'], ['/regras', 'Regras'], ['/fotos', 'Fotos']] as const;

export function BottomNav() {
  return (
    <nav className={styles.nav} aria-label="Principal">
      {PAGES.map(([to, label]) => (
        <NavLink key={to} to={to} className={({ isActive }) => (isActive ? styles.ativo : '')}>{label}</NavLink>
      ))}
    </nav>
  );
}
