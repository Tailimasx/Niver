import { Navigate, Outlet } from 'react-router-dom';
import { getMe, type Guest } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { BottomNav } from './BottomNav';
import { Loading, Trouble } from './Notices';

/** Telas de quem já entrou. O banco é quem protege os dados; aqui só evitamos telas vazias. */
export default function GuestArea() {
  const { data, error, retry } = useLoad<Guest | null>(getMe);
  if (error) return <Trouble message={error} onRetry={retry} />;
  if (data === undefined) return <Loading />;
  if (data === null) return <Navigate to="/" replace />;
  return (
    <>
      <Outlet context={data} />
      <BottomNav isAdmin={data.isAdmin} />
    </>
  );
}
