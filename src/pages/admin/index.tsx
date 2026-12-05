import { Loading, Trouble } from '../../components/Notices';
import { adminStatus, type AdminStatus } from '../../lib/adminApi';
import { useLoad } from '../../lib/useLoad';
import Guests from './Guests';
import Login from './Login';

export default function Admin() {
  const { data, error, retry } = useLoad<AdminStatus>(adminStatus);
  if (error) return <Trouble message={error} onRetry={retry} />;
  if (!data) return <Loading />;
  if (data === 'admin') return <Guests onSignOut={retry} />;
  return <Login step={data} onDone={retry} />;
}
