import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import GuestArea from './components/GuestArea';
import Gallery from './pages/Gallery';
import Home from './pages/Home';
import Identify from './pages/Identify';
import Invite from './pages/Invite';
import Ranking from './pages/Ranking';
import Return from './pages/Return';
import Rules from './pages/Rules';
import Upload from './pages/Upload';
import { Loading } from './components/Notices';

// o painel só baixa para quem abre /admin: convidados carregam menos no celular
const Admin = lazy(() => import('./pages/admin'));

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/entrar" element={<Identify />} />
      <Route path="/voltar" element={<Return />} />
      <Route element={<GuestArea />}>
        <Route path="/convite" element={<Invite />} />
        <Route path="/regras" element={<Rules />} />
        <Route path="/fotos" element={<Gallery />} />
        <Route path="/enviar" element={<Upload />} />
        <Route path="/ranking" element={<Ranking />} />
      </Route>
      <Route path="/admin" element={<Suspense fallback={<Loading />}><Admin /></Suspense>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
