import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the project at https://<user>.github.io/cascadia/.
// Dev server stays at '/'. HashRouter handles client-side routes, so no 404.html trick is needed.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/cascadia/' : '/',
  plugins: [react()],
}));
