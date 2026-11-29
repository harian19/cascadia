import { lazy, Suspense } from 'react';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { Route, Routes } from 'react-router-dom';
import { HomePage } from './pages/HomePage.tsx';
import { SvgDefs } from './ui/SvgDefs.tsx';
import { HoverTipLayer } from './ui/HoverTip.tsx';

// The game screen (board, zoom, dialogs) loads on demand so the home page stays light.
const GamePage = lazy(() => import('./pages/GamePage.tsx').then((m) => ({ default: m.GamePage })));
const RoomPage = lazy(() => import('./pages/RoomPage.tsx').then((m) => ({ default: m.RoomPage })));

export function App() {
  return (
    // Respect the OS "reduce motion" setting; LazyMotion ships only the DOM animation features we use.
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation} strict>
        <SvgDefs />
        <HoverTipLayer />
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/play/:seed" element={<GamePage />} />
            <Route path="/room/:roomId" element={<RoomPage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        </Suspense>
      </LazyMotion>
    </MotionConfig>
  );
}
