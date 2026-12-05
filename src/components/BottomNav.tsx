import { NavLink } from 'react-router-dom';
import styles from './BottomNav.module.css';

const PAGES = [['/convite', 'Convite'], ['/regras', 'Regras'], ['/fotos', 'Fotos'], ['/ranking', 'Ranking']] as const;

export function BottomNav({ isAdmin = false }: { isAdmin?: boolean }) {
  const pages = isAdmin ? [...PAGES, ['/admin', 'Painel'] as const] : PAGES;
  return (
    <nav className={styles.nav} aria-label="Principal">
      {pages.map(([to, label]) => (
        <NavLink key={to} to={to} className={({ isActive }) => (isActive ? styles.ativo : '')}>{label}</NavLink>
      ))}
    </nav>
  );
}
