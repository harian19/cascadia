# Cascadia (unofficial 2-player online)

An unofficial fan project: a 2-player online version of the board game **Cascadia**.

Cascadia is designed by Randy Flynn and published by Flatout Games. All rights to the
game, its name and artwork belong to Flatout Games and its designers. This project is
not affiliated with, endorsed by, or sponsored by them.

This repository is private for now.

## Layout

- `packages/core`: pure TypeScript game rules, shared by the browser and the Supabase Edge Function
- `apps/web`: Vite + React + TypeScript frontend (GitHub Pages)
- `supabase/`: Supabase project config
- `docs/RULES.md`: the rules as implemented, with rule IDs and open questions

## Scripts

```sh
npm install
npm run dev        # start the web app
npm test           # run tests
npm run typecheck  # typecheck all workspaces
npm run build      # build the web app
```

## Credits

- Wildlife and nature icons: [game-icons.net](https://game-icons.net) (bear-head, deer-head,
  salmon, eagle-head, fox-head, pine-tree), licensed
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Regenerate with
  `node apps/web/scripts/extract-icons.mjs`.
- Fonts: Zilla Slab and Inter (SIL Open Font License), self-hosted via Fontsource.
