import { Route, Routes } from 'react-router-dom';
import { GamePage } from './pages/GamePage.tsx';
import { HomePage } from './pages/HomePage.tsx';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/play/:seed" element={<GamePage />} />
      <Route path="*" element={<HomePage />} />
    </Routes>
  );
}
