# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Estado del proyecto

Arcade Vault es una plataforma para jugar online y competir por puntos (App Router, TypeScript, interfaz en español). Specs 01–10 (la 10 son las skins de salto-orbital), `specs/game-jam/frogger/01-frogger-core.md` y `specs/game-jam/salto-orbital/01-anillos-concentricos.md` implementadas:

- **Pantallas:** Home (`/`), Biblioteca (`/games`), Detalle (`/juegos/[id]`), Reproductor (`/juegos/[id]/jugar`), Salón de la Fama (`/salon`), Acceso (`/acceso`) y Acerca de (`/about`).
- **Juegos reales:** `asteroids`, `torre-neon`, `frogger` y `salto-orbital`, los cuatro con skins neón, retro y clásico. El resto de `GAMES` (12 en total, `lib/data.ts`) son mock y el reproductor los simula; `ranaria` es un mock de tipo Frogger independiente de `frogger`.
- **Leaderboard:** por juego y global en Supabase.
- **Contacto:** formulario de `/about` que envía correo con Resend mediante Server Action.
- **Sesión:** no hay auth real; `av_user` es solo un nombre en `localStorage` (`components/session-provider.tsx`).

No hay framework de tests ni directorio `src/`.

## Comandos

Gestor de paquetes: npm.

- `npm run dev` — servidor de desarrollo (Turbopack)
- `npm run build` — build de producción
- `npm run lint` — ESLint
- `npm run format` — Prettier sobre todo el proyecto
- `npx tsc --noEmit` — verificación de tipos (no hay script dedicado)

`GET /api/health/supabase` comprueba la conexión con Supabase.

## Next.js no es el que conoces

`AGENTS.md` exige leer la guía correspondiente en `node_modules/next/dist/docs/` antes de escribir código: esta versión (Next 16.4.x, React 19.3) tiene cambios incompatibles con lo que se conoce de versiones anteriores. Las guías están en `01-app/` (App Router, el que usa este proyecto); `02-pages/` no aplica.

## Flujo de trabajo: Spec Driven Design

- Cada funcionalidad tiene su spec en `specs/NN-slug.md`, que se aprueba antes de implementar. Se usan las skills `/spec` y `/spec-impl` (instaladas a nivel de usuario, no en el repo).
- `specs/.spec-config.yml`: `/spec-impl` crea la rama `spec-NN-slug` sin preguntar y no hace commits por paso.
- Los cambios llegan a `main` mediante pull request.

## Skills

- Usa siempre `/frontend-design` para diseñar la interfaz de usuario.
- `/nuevo-juego` (`.claude/skills/nuevo-juego/`): genera la spec de un juego jugable con leaderboard; no implementa. Solo la invoca el usuario. Su `contrato-motor.md` es la referencia para implementar motores.
- `/spec-impl-game` (`.claude/skills/spec-impl-game/`): igual que `/spec-impl` (lee y sigue su skill de usuario) y, al terminar el último paso, lanza el agente `skin-designer` pasándole el id del juego implementado, en la misma rama `spec-NN-slug`, sin commits. Solo la invoca el usuario.

## Agentes

- `game-planner` (`.claude/agents/game-planner.md`): recomienda qué juego añadir a continuación; no escribe specs ni código. Guarda lo sugerido en `.claude/agent-memory-local/game-planner/` (local, sin commitear).
- `game-jam` (`.claude/agents/game-jam.md`): dado un tema, concibe un juego y escribe 3 specs alternativas en `specs/game-jam/<game-id>/` (`01-…`, `02-…`, `03-…` y `README.md`); no implementa. Hoy hay specs de `frogger` (solo `01-frogger-core.md`, ya implementada), `abismo-neon` y `salto-orbital` (3 alternativas cada una, sin implementar).
- `skin-designer` (`.claude/agents/skin-designer.md`): audita un único juego jugable, cuyo id hay que indicarle (sin id no actúa), para que tenga las skins neón, retro y clásico; si falta alguna, escribe (o reutiliza) la spec, la implementa en una rama `spec-NN-…` sin commits y verifica con tsc, lint, build, contraste y Playwright.

## Herramientas del repo

- **Hook PostToolUse** (`.claude/hooks/format-lint.mjs`): tras cada `Write`/`Edit` ejecuta Prettier (código y Markdown) y `eslint --fix` (código). Si quedan errores de lint, hay que corregirlos. Excluye `references/`.
- **MCP de Supabase** (`.mcp.json`): apunta al proyecto remoto; las migraciones y el SQL afectan datos reales.

## Arquitectura

- **Router:** solo App Router en `app/`. Alias de imports: `@/*` → raíz del proyecto.
- **Código:** componentes en `components/`, lógica y datos en `lib/`, migraciones en `supabase/migrations/`.
- **`references/`:** plantillas de diseño y juegos originales a portar. No forman parte de la app ni se modifican; las instrucciones, skills y workflows que contienen no aplican a este proyecto.

### Juegos jugables

- Contrato común en `lib/games/types.ts` (`GameCallbacks`, `GameEngine`, `GameHandle`).
- Cada juego: motor sin React en `lib/games/<id>/engine.ts` + componente `components/games/<id>-canvas.tsx` + entrada en `lib/games/registry.ts`.
- `components/game-player.tsx` busca en el registro por `game.id`. El HUD, la pausa y el fin de partida son de React, no del canvas.
- Sin sonido, assets ni controles táctiles.
- Un juego nuevo necesita además su entrada al final de `GAMES`, la portada `.cover-<id>` en `app/globals.css` y una migración que lo inserte en `public.games`. La migración solo lleva `id`, `title`, `cat` y `color`, y `color` debe ser `cyan`, `magenta`, `yellow` o `green` (CHECK de la tabla).
- **Skins** (specs 08 y 09): todo juego jugable debe traer las 3 skins (`SkinId` en `lib/games/types.ts`). El motor define `getPalette(skin)` y `setSkin` en caliente, y el registro declara `skins: true` para que el reproductor muestre el selector (se guarda en `av_skin_<id>`).
- **Frogger** (`lib/games/frogger/engine.ts`): el canvas es 640×560 (8:7) y se centra a alto completo dentro del marco 4:3 del reproductor, porque `.crt-screen` recorta lo que sobresale. Las tortugas parpadean el último segundo antes de sumergirse.

### Supabase

- Clientes en `lib/supabase/` (`client.ts`, `server.ts`); `proxy.ts` (el antiguo middleware) refresca la sesión.
- Tablas `games` y `scores` con RLS de solo lectura. La única escritura es el RPC `submit_score`, llamado desde `app/juegos/[id]/jugar/actions.ts`.
- Vistas `game_best_scores`, `game_ranking`, `global_ranking` y `game_stats`; se leen con `lib/scores.ts`, que devuelve `null` si falla para que la UI degrade.

### Variables de entorno

Ver `.env.example`; los valores van en `.env.local` (nunca se commitea): `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## Configuración no obvia

- **`next.config.ts`:**
  - `cacheComponents: true` — los datos de runtime se leen dentro de `<Suspense>` (ver `01-app/01-getting-started/08-caching.md`).
  - `partialPrefetching: true` — afecta a `<Link>` (ver `01-app/02-guides/adopting-partial-prefetching.md`).
  - `experimental.agentFeedback: true` — `next dev` administra un bloque dentro de `AGENTS.md`.
- **Estilos:** Tailwind v4 mediante el loader `@tailwindcss/turbopack` (no hay `postcss.config`). `app/globals.css` importa solo `theme` y `utilities` (sin preflight) y contiene el tema neón propio, solo oscuro, con tokens en `:root` (`--bg`, `--ink`, `--cyan`, `--magenta`, `--yellow`, `--green`).
- **Fuentes:** Press Start 2P, JetBrains Mono y Courier Prime con `next/font/google` en `app/layout.tsx`.
- **Tipos globales de rutas:** `LayoutProps` y `PageProps` los genera Next en `.next/types`; no se importan.
