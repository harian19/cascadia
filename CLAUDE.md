# Cascadia multiplayer

## Goal
2-player online Cascadia, friends-only. Vite + React + TS frontend on GitHub Pages,
Supabase backend. Port rules from ../cascadia-reference (read-only reference, do not edit). The reference cascadia is single player version.

## Architecture rules
- packages/core is pure, deterministic TypeScript: no DOM, no Math.random, no network.
  Randomness comes from a seeded RNG passed in.
- Core exports applyMove(state, move) and scoring; the browser and the Supabase Edge
  Function both import it. Rules exist in exactly one place.
- Players do a turn locally and submit once. Nature-token wipes are separate moves.
- All writes go through the submit_move function, never direct table updates.
  RLS enabled on every table. Draw bags live in a table clients cannot read.
- Never put secrets in VITE_ variables or commit .env files.

## Working style
- Small steps. Write a plan first for anything touching more than 3 files.
- Local run must connect to a local docker instance of supabase db not the server.
- Write tests before or with the code. Scoring must match fixtures from the legacy game.
- Run tests and typecheck before saying a step is done. Commit after each green step.
- Don't modify files outside the current step's scope.

## Commands
- npm test, npm run typecheck, npm run dev (fill in once scaffolded)

