import { Navigate, Route, Routes } from 'react-router-dom';
import Home from './pages/Home';
import Identify from './pages/Identify';
import Return from './pages/Return';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/entrar" element={<Identify />} />
      <Route path="/voltar" element={<Return />} />
      <Route path="/convite" element={<main className="tela verde centro" data-testid="pagina-convite"><h1>O convite chega já já</h1></main>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
