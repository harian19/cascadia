import { MotionConfig } from 'motion/react';
import { Route, Routes } from 'react-router-dom';
import { GamePage } from './pages/GamePage.tsx';
import { HomePage } from './pages/HomePage.tsx';

export function App() {
  return (
    // Respect the OS "reduce motion" setting for every animation.
    <MotionConfig reducedMotion="user">
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/play/:seed" element={<GamePage />} />
        <Route path="*" element={<HomePage />} />
      </Routes>
    </MotionConfig>
  );
}
