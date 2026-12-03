# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Arcade Vault: a platform to play games online and compete for the highest score (see `README.md`). The UI copy is in Spanish. The project follows a spec-driven workflow (see [Workflow](#spec-driven-workflow)).

There is no test runner configured. Verify changes with `npm run lint`, `npm run build` and the running app.

## Commands

```bash
npm run dev          # next dev
npm run build        # next build
npm start            # next start
npm run lint         # eslint (flat config, eslint.config.mjs)
npm run format       # prettier --write .
npm run db:new <name>  # new migration in supabase/migrations/
npm run db:push      # apply pending migrations to the remote project
npm run db:types     # regenerate lib/supabase/database.types.ts
```

## Next.js version warning

`AGENTS.md` states this Next.js (16.4.4, React 19.3) has breaking changes versus common training data. Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/` (`01-app`, `02-pages`, `03-architecture`, `04-community`; start at `index.md`). Heed deprecation notices.

## Skills

- Usa siempre `/frontend-design` para diseñar la interfaz de usuario.
- `/spec` — designs a spec in `specs/` through clarifying questions. Writes no code.
- `/spec-impl <NN-slug>` — implements an **approved** spec step by step.
- `/add-game <reference folder | description>` — project skill (`.claude/skills/add-game/`): specialization of `/spec` that writes the spec to port or create a playable game with leaderboard. Support files: `contract.md`, `leaderboard.md`, `porting.md`, `spec-skeleton.md`. Where they disagree with the code (e.g. the generic game contract already exists), the code wins.

`/spec` and `/spec-impl` come from `Klerith/fernando-skills` (pinned in `skills-lock.json`; files live in `.agents/skills/`, symlinked from `.claude/skills/`).

## Spec-driven workflow

- Specs are `specs/NN-slug.md`, written in Spanish, with a `**Status:**` header (`Borrador` / `En revisión` / `Aprobado` / `Implementado` / `Obsoleto`). Only the user moves a spec to `Aprobado`.
- `specs/.spec-config.yml` sets `AutoCreateBranch: true`: `/spec-impl` works on branch `spec-NN-slug`. Work is merged into `master` through pull requests.
- Done so far: 01 visual MVP, 02 home landing, 03 about page + contact form (Resend), 04 Supabase base, 05 ROCAS, 06 leaderboard, 07 CAÍDA + generic game contract, 08 BLOQUE BUSTER, 09 SERPENTINA. The spec headers are the source of truth for status.

## Features and routes

| Route               | What it is                                                                               |
| ------------------- | ---------------------------------------------------------------------------------------- |
| `/`                 | Home landing (activity, top players, stats and pricing are mock data)                    |
| `/games`            | Game library with categories... and more, (see /home/admin/Escritorio/ClaudeCode/05-arcade-vault/references/implemented-games.md) when you need to check which games are implemented and how to implement new ones.                                                    |
| `/juego/[id]`       | Game detail                                                                              |
| `/juego/[id]/jugar` | CRT player: HUD, pause, game-over modal                                                  |
| `/salon`            | Hall of Fame: real top 10 per game from Supabase (`?juego=<id>`, default `rocas`)        |
| `/auth`             | **Simulated** login; the session lives in `localStorage` (`av_user`) via `UserProvider`  |
| `/about`            | About page + contact form (`app/about/actions.ts` → Resend, server validation, honeypot) |
| `/api/health`       | Supabase connectivity check                                                              |

- Playable games: `rocas` (Asteroids), `caida` (falling pieces), `bloque-buster` (brick breaker), `serpentina` (snake). The other cards in `lib/data.ts` are simulated: random score, "MODO DEMO · NO PUNTÚA", nothing saved.
- Not built yet: real auth, server-side anti-cheat / rate limiting, touch controls, sound, real data on Home and game detail.

## Architecture

- App Router only (`app/`), TypeScript strict, path alias `@/*` → repo root.
- `components/` UI (subfolders `about/`, `games/`, `hall/`, `home/`); `lib/` logic and data; `lib/data.ts` holds the static game catalog and mock data.
- `next.config.ts` enables `cacheComponents`, `partialPrefetching` and `experimental.agentFeedback`. `cacheComponents` changes caching and dynamic-rendering semantics, so check the docs before writing data fetching. Runtime data (`params`, `searchParams`) is awaited inside `<Suspense>` (see `app/salon/page.tsx` and `app/juego/[id]/jugar/page.tsx`).
- Pages use the globally typed `LayoutProps` / `PageProps` helpers (no import needed).
- Tailwind v4 is wired through Turbopack (`*.css` rule with `@tailwindcss/turbopack` in `next.config.ts`). Theme tokens and the site styles (neon palette, CRT) live in `app/globals.css`.
- Fonts via `next/font/google` in `app/layout.tsx`: Press Start 2P, JetBrains Mono, Courier Prime.

### Games

- Contract in `lib/games/types.ts` (`GameFactory`, `GameEngine`, `GameCallbacks`, `PlayableGame`). Each engine lives in `lib/games/<engine>/` (`constants.ts`, `entities.ts`, `engine.ts`) and is registered in `PLAYABLE_GAMES` (`lib/games/registry.ts`).
- `components/game-player.tsx` and `components/games/game-canvas.tsx` are generic: HUD, lives, extra stats and controls legend come from the registry. Do not compare game ids there.
- Engines use a fixed 800×600 logical world, no module-level mutable state, and no HUD, game-over or pause of their own on the canvas. `destroy()` must be idempotent (Strict Mode).
- The registry keys must match the ids with `playable = true` in `public.games`. Each new game needs a migration that sets it.

### Supabase and leaderboard

- Remote project only (no local Docker stack). Setup steps are in `README.md`.
- Clients in `lib/supabase/`: `server.ts` (cookies; Server Components, Actions, Route Handlers), `client.ts` (`"use client"`), `public.ts` (no cookies; server-only reads inside `'use cache'`). `database.types.ts` is generated: never edit it by hand.
- Schema: tables `games` and `scores`, view `leaderboard` (best score per player per game). RLS allows public reads and anonymous inserts only for playable games; no update/delete.
- `lib/leaderboard/`: `actions.ts` (`submitScore`, `getPlayerBest`), `queries.ts` (`getTopScores`, cached with tag `leaderboard:<gameId>`), `validation.ts` (same rules as the table `CHECK`s).
- Schema changes go through versioned migrations; run `npm run db:types` afterwards.
- The Supabase MCP server is configured in `.mcp.json`. It acts on the remote project.

## Environment variables

Listed in `.env.example`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_DB_PASSWORD` (CLI only), `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL`. Never read `.env`; code accesses values through `process.env`.

## Tooling

- A `PostToolUse` hook (`.claude/settings.json` → `.claude/hooks/format-lint.sh`) runs Prettier and `eslint --fix` on every file written or edited; ESLint errors are reported back and must be fixed.
- Save Playwright screenshots in `.playwright-screenshots/` (git-ignored).

## References (read-only sources)

- `references/templates/` — original prototype UI (JSX + `styles.css`, plus `home-about/`): design and data-shape source.
- `references/started-games/` — original vanilla JS games (`02-asteroids`, `03-tetris`, `04-arkanoid`) used for ports. Never modify them or load them via `<script>` / iframe.
- `references/source-assets/` — raw assets. `snake-assets/` is ripped third-party art: do not publish it (SPEC 09).
