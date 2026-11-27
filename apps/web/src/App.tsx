import { Link, Route, Routes } from 'react-router-dom';
import { gameTitle } from '@cascadia/core';

export function App() {
  return (
    <main>
      <h1>{gameTitle()}</h1>
      <p>Unofficial fan project. Not affiliated with Flatiron Games.</p>
      <nav>
        <Link to="/">Home</Link> · <Link to="/about">About</Link>
      </nav>
      <Routes>
        <Route path="/" element={<p>Home</p>} />
        <Route path="/about" element={<p>About</p>} />
      </Routes>
    </main>
  );
}
