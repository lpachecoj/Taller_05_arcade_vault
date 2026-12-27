# SPEC 06 — Leaderboard por juego y global con tabla de juegos en Supabase

> **Status:** implementado

> **Depends on:** SPEC 01 (reproductor, Salón, Detalle, Biblioteca, `SessionProvider`), SPEC 04 (clientes de Supabase en `lib/supabase/`), SPEC 05 (Asteroids; su criterio de guardado en `av_scores` queda sustituido)
> **Date:** 2026-12-02
> **Objective:** Crear en Supabase las tablas `games` y `scores` con rankings por juego y global, y conectarlas al reproductor, al Salón de la Fama, al Detalle y a la Biblioteca en lugar de los datos mock y de `av_scores`.

## Por qué existe esta spec

Hoy los puntajes son decorativos: el Salón y el Detalle muestran `seededScores()` (datos inventados), las tarjetas muestran `best` y `plays` mock, y el modal de fin de partida guarda en `localStorage` (`av_scores`), que nadie lee. SPEC 04 dejó Supabase conectado pero sin tablas, justo para este paso.

No hay autenticación real (`av_user` es solo un nombre local), así que cualquiera puede enviar cualquier nombre y puntaje. Esta spec lo asume y lo acota (validación en la base de datos, sin escritura directa), pero **no** lo resuelve: el anti-trampas fuerte llega con el auth real.

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de Server Actions / mutaciones, `cacheComponents` (lectura de datos dinámicos dentro de `<Suspense>`) y `partialPrefetching`.

## Alcance

**Dentro:**

- Migraciones en `supabase/migrations/` con las tablas `games` y `scores`, RLS, la función `submit_score` y las vistas de ranking y estadísticas.
- `games` se siembra con los 9 juegos actuales (`id`, `title`, `cat`, `color`). `GAMES` de `lib/data.ts` sigue siendo la fuente de portadas y textos.
- Registro de puntajes **por juego**, con un ranking por juego (mejor marca de cada jugador).
- Ranking **global**: suma, por jugador, de su mejor puntaje en cada juego.
- `lib/scores.ts`: lecturas de servidor (ranking por juego, ranking global, estadísticas por juego).
- Server Action `submitScore` en `app/juegos/[id]/jugar/actions.ts`, que llama a la función RPC `submit_score`.
- Reproductor (`GamePlayer`): "GUARDAR PUNTUACIÓN" guarda en Supabase, con estados de guardando y error. Aplica a Asteroids y a los 8 juegos simulados.
- Salón de la Fama (`/salon`): pestaña **GLOBAL** más una pestaña por juego, con datos reales y estado vacío.
- Detalle (`/juegos/[id]`): top 10 real del juego y, en la franja de estadísticas, "Partidas" y "Mejor global" reales.
- Biblioteca (`/games`): la marca "mejor" de cada tarjeta sale de la base de datos (`—` si no hay datos).
- Se retiran `av_scores`, `saveScore`, `PuntuacionGuardada`, `seededScores` y los campos mock `best` y `plays` de `GAMES`.
- Se actualizan los criterios de SPEC 01 y SPEC 05 que dependen de `av_scores` o del mock.

**Fuera de alcance (specs futuras):**

- Autenticación real, identidad verificada del jugador y anti-trampas fuerte.
- Limitación de frecuencia (rate limit) y moderación de nombres.
- Realtime (actualización en vivo del ranking) y Edge Functions.
- Datos semilla de puntajes falsos y migración de lo ya guardado en `av_scores` (se descarta).
- `games` como fuente completa del catálogo (títulos, textos y portadas siguen en `lib/data.ts`).
- Filtros por periodo (semana, mes), paginación y perfil de jugador.
- Clave secreta o `service_role`.
- Tipos generados con `supabase gen types` (se usan interfaces manuales).
- Controles táctiles y convertir en jugables los 8 juegos simulados.
- Tests automatizados.

## Modelo de datos

Migración (el nombre exacto de archivo usa la versión que registre la base, ver paso 2):

```sql
create table public.games (
  id    text primary key,                 -- mismo id que GAMES: "asteroids", "bloque-buster"…
  title text not null,
  cat   text not null check (cat in ('ARCADE','PUZZLE','SHOOTER','VERSUS')),
  color text not null check (color in ('cyan','magenta','yellow','green'))
);

create table public.scores (
  id          bigint generated always as identity primary key,
  game_id     text not null references public.games (id),
  player_name text not null
    check (player_name = upper(btrim(player_name)) and char_length(player_name) between 1 and 10),
  score       integer not null check (score between 0 and 9999999),
  created_at  timestamptz not null default now()
);
create index scores_game_score_idx on public.scores (game_id, score desc);
```

Seguridad:

| Objeto              | `anon` / `authenticated`                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `games`             | RLS activo, solo `SELECT`                                                                  |
| `scores`            | RLS activo, solo `SELECT`; sin `INSERT`, `UPDATE` ni `DELETE` (se revocan los privilegios) |
| `submit_score(...)` | `EXECUTE` permitido (se revoca a `public`)                                                 |
| Vistas              | `security_invoker = true`, solo lectura                                                    |

Función de escritura (única vía de inserción):

```sql
-- SECURITY DEFINER, set search_path = '' y referencias con esquema (public.scores)
create function public.submit_score(p_game_id text, p_player_name text, p_score integer)
returns void;
-- Normaliza p_player_name (btrim + upper). Falla si el juego no existe, si el nombre
-- queda vacío o supera 10 caracteres, o si p_score está fuera de 0..9999999.
```

Vistas (lecturas con la publishable key):

```sql
game_best_scores -- (game_id, player_name, score, achieved_at): mejor marca de cada jugador por juego;
                 -- DISTINCT ON (game_id, player_name) ordenado por score desc, created_at asc
game_ranking     -- game_best_scores + rank = row_number() por juego (score desc, achieved_at asc)
global_ranking   -- (player_name, total_score, games_played, rank): suma de game_best_scores por jugador;
                 -- rank = row_number() por total_score desc, player_name asc
game_stats       -- (game_id, plays, best_score): count y max de scores por juego, 0 si no hay filas
```

Contrato de `lib/scores.ts` y de la Server Action:

```ts
export interface RankingRow {
  rank: number;
  name: string;
  score: number;
  date: string; // ISO 8601 (achieved_at)
}
export interface GlobalRankingRow {
  rank: number;
  name: string;
  total: number;
  games: number;
}
export interface GameStats {
  plays: number;
  best: number;
}

export async function getGameRanking(
  gameId: string,
  limit = 10,
): Promise<RankingRow[] | null>;
export async function getGlobalRanking(
  limit = 10,
): Promise<GlobalRankingRow[] | null>;
export async function getGameStats(): Promise<Record<string, GameStats> | null>;
// Todas devuelven null si faltan variables de Supabase o la consulta falla (detalle en console.error).

// app/juegos/[id]/jugar/actions.ts ("use server")
export type SubmitScoreResult =
  { ok: true } | { ok: false; error: "invalido" | "conexion" };
export async function submitScore(input: {
  game: string;
  score: number;
  name: string;
}): Promise<SubmitScoreResult>;
```

Convenciones:

- Jugador = `player_name` (texto en mayúsculas, 1–10 caracteres). Dos personas con el mismo nombre comparten marca; es una limitación asumida hasta que haya auth.
- `INVITADO` (nombre por defecto) también puntúa y se agrupa como un solo jugador.
- Los rankings muestran un jugador una sola vez por juego (su mejor marca). Empates: gana la marca más antigua.
- `submitScore` valida tipos y rangos en el servidor antes de llamar al RPC (`score` entero entre 0 y 9.999.999, `name` entre 1 y 10 caracteres tras `trim`) y solo usa `lib/supabase/server.ts` con la publishable key. Nunca devuelve el mensaje original del error: lo registra con `console.error` y responde `"invalido"` o `"conexion"`.
- Las lecturas se hacen dentro de `<Suspense>` en componentes de servidor, sin `"use cache"`: los datos son dinámicos y siempre frescos.
- Las fechas se formatean en el cliente con `timeZone: "UTC"` y locale `es-ES` (`DD/MM/AAAA`) para evitar desajustes de hidratación.
- Si Supabase no responde, las páginas siguen renderizando: los rankings muestran "RANKING NO DISPONIBLE" y las tarjetas `—`. No hay respaldo en `localStorage` (una sola fuente de verdad, como en SPEC 04).
- El Salón pide hasta 50 filas por pestaña, muestra 10 y calcula "TU MEJOR MARCA" con esas 50; si el jugador de la sesión no aparece, el bloque se omite.

## Plan de implementación

Cada paso deja la app compilando y ejecutable (`npm run dev`).

1. Leer en `node_modules/next/dist/docs/01-app/` las guías de Server Actions, `cacheComponents` (datos dinámicos en `<Suspense>`) y `partialPrefetching`. Consultar con `search_docs` de Supabase las prácticas de `SECURITY DEFINER` (`search_path`) y vistas con `security_invoker`. Anotar restricciones, por ejemplo si la caché de rutas del cliente puede mostrar un Salón desactualizado tras guardar.
2. Crear la migración de tablas (`games`, `scores`, índice, RLS, revocación de escritura) y la siembra de los 9 juegos. Aplicarla con el MCP (`apply_migration`) y renombrar el archivo de `supabase/migrations/` para que coincida con la versión que devuelve `list_migrations`. Verificar con `list_tables` y `execute_sql` (9 filas en `games`, 0 en `scores`).
3. Crear la migración de la función `submit_score` y las vistas `game_best_scores`, `game_ranking`, `global_ranking` y `game_stats`. Aplicarla y verificar con `execute_sql`: inserción válida por la función (jugador `TEST_A`, `TEST_B`), rechazo de juego inexistente, nombre vacío, nombre de 11 caracteres y puntaje fuera de rango, y rechazo del `INSERT` directo como `anon`. Ejecutar `get_advisors` (seguridad) y registrar sus avisos.
4. Crear `lib/scores.ts` con las tres lecturas y las interfaces del contrato. Verificar con `npx tsc --noEmit`.
5. Crear `app/juegos/[id]/jugar/actions.ts` con `submitScore` (validación, llamada al RPC, resultado tipado). Verificar con `npx tsc --noEmit`.
6. Integrar en `components/game-player.tsx`: "GUARDAR PUNTUACIÓN" llama a `submitScore`; estados `guardando` (botón deshabilitado) y `error` (mensaje "NO SE PUDO GUARDAR · REINTENTA" sin marcar `saved`). Quitar `saveScore` y `SCORES_KEY` de `components/session-provider.tsx`.
7. Detalle: en `app/juegos/[id]/page.tsx` leer `getGameRanking(id)` y `getGameStats()` dentro de `<Suspense>`; adaptar `components/leaderboard.tsx` a `RankingRow[]` con estado vacío y de error; "Partidas" y "Mejor global" reales.
8. Biblioteca: leer `getGameStats()` en `app/games/page.tsx` y pasarlo a `components/library.tsx` y `components/game-card.tsx` (`—` si no hay dato). Después eliminar `best` y `plays` de `Juego` y de las 9 entradas de `GAMES`.
9. Salón: en `app/salon/page.tsx` leer en servidor el ranking global y el de cada juego (dentro de `<Suspense>`) y pasarlos a `components/hall-of-fame.tsx` como props. Pestaña GLOBAL primero (columnas RANGO, JUGADOR, PUNTUACIÓN, JUEGOS), pestañas por juego (RANGO, JUGADOR, PUNTUACIÓN, FECHA), podio con datos reales, estado vacío y "TU MEJOR MARCA" según la convención. Ajustes mínimos de CSS en `app/globals.css` si hacen falta (estado vacío, 10 pestañas).
10. Limpieza: eliminar `seededScores`, `Puntuacion` y `PuntuacionGuardada` de `lib/data.ts` si quedan sin uso. Actualizar los criterios de SPEC 01 y SPEC 05 (ver criterios). Ejecutar `npm run build` y `npm run lint`. Verificación manual completa en el navegador y borrar las filas de prueba (`delete from public.scores where player_name like 'TEST\_%'`).

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript y `npm run lint` sin errores.
- [ ] `list_tables` muestra `games` y `scores` en `public`, ambas con RLS activo; `games` tiene 10 filas con los mismos `id` que `GAMES`. _(Actualizado: con SALTO ORBITAL y FURIA VIAL el catálogo tiene 13 juegos; ARCADE deja 6, VERSUS deja 2 y el Salón, GLOBAL + 13 pestañas.)_
- [ ] Un `INSERT`, `UPDATE` o `DELETE` directo sobre `scores` con el rol `anon` es rechazado; `submit_score` con datos válidos inserta una fila.
- [ ] `submit_score` rechaza juego inexistente, nombre vacío o de más de 10 caracteres, y puntaje menor que 0 o mayor que 9.999.999. El nombre se guarda en mayúsculas y sin espacios en los extremos.
- [ ] Con dos puntajes del mismo jugador en el mismo juego, `game_ranking` lo muestra una sola vez con el mayor; en un empate, primero el más antiguo.
- [ ] `global_ranking` devuelve, por jugador, la suma de su mejor marca en cada juego y `games_played` coincide con los juegos en que puntuó.
- [ ] `grep` de `sb_secret_`, `service_role` y `SUPABASE_SERVICE` en el repositorio (sin `node_modules` ni `.next`) no encuentra nada.
- [ ] Al guardar un puntaje desde `/juegos/asteroids/jugar` aparece `▸ PUNTUACIÓN GUARDADA_` y la fila existe en `scores` con `game_id = 'asteroids'`.
- [ ] Al guardar desde `/juegos/bloque-buster/jugar` (juego simulado) la fila se guarda con `game_id = 'bloque-buster'`.
- [ ] Con Supabase inalcanzable (URL inválida en `.env.local`), guardar muestra el mensaje de error, el botón vuelve a habilitarse y no se muestra "PUNTUACIÓN GUARDADA".
- [ ] `submitScore` con `score` negativo, decimal o `NaN`, o con nombre vacío, devuelve `{ ok: false, error: "invalido" }` sin llamar a la base.
- [ ] Tras guardar un puntaje y navegar a `/salon` y a `/juegos/<id>`, la nueva marca aparece sin recargar el navegador (o, si la guía de Next obliga a otra cosa, queda anotado en Decisiones).
- [ ] `/salon` muestra la pestaña GLOBAL primero, más 10 pestañas de juegos; con una pestaña sin puntajes se ve "AÚN NO HAY PUNTAJES" y no se rompe el podio. _(Actualizado: con SALTO ORBITAL y FURIA VIAL el catálogo tiene 13 juegos; ARCADE deja 6, VERSUS deja 2 y el Salón, GLOBAL + 13 pestañas.)_
- [ ] En `/salon`, el podio y la tabla de cada pestaña coinciden con `game_ranking` (top 10) y la pestaña GLOBAL con `global_ranking`.
- [ ] Con sesión iniciada y el nombre en el top 50, `/salon` muestra "TU MEJOR MARCA" con su rango real; sin marca, el bloque no aparece.
- [ ] `/juegos/asteroids` muestra el top 10 real, "Partidas" igual a `count(*)` de sus `scores` y "Mejor global" igual a su `max(score)`; sin puntajes, "Partidas" 0 y estado vacío en el ranking.
- [ ] `/games` muestra en cada tarjeta la mejor marca real (`—` si no hay) y las 10 tarjetas siguen apareciendo. _(Actualizado: con SALTO ORBITAL y FURIA VIAL el catálogo tiene 13 juegos; ARCADE deja 6, VERSUS deja 2 y el Salón, GLOBAL + 13 pestañas.)_
- [ ] Sin las variables de Supabase, `/`, `/games`, `/salon`, `/juegos/asteroids` y `/juegos/asteroids/jugar` responden 200 con "RANKING NO DISPONIBLE" o `—`, sin error de servidor.
- [ ] No quedan referencias a `av_scores`, `saveScore`, `seededScores`, `PuntuacionGuardada`, `.best` ni `.plays` de `Juego` en `app/`, `components/` ni `lib/`.
- [ ] La Home sigue mostrando las mismas 6 mini-tarjetas y los 10 juegos mantienen su portada.
- [ ] La consola no muestra errores de hidratación en `/salon`, `/games` ni `/juegos/asteroids`.
- [ ] Los criterios de SPEC 01 sobre Salón y Detalle con puntajes mock, y el de SPEC 05 sobre guardado en `av_scores`, quedan reemplazados por referencias a esta spec.
- [ ] No quedan filas de prueba (`player_name like 'TEST\_%'`) en `scores` tras la verificación.

## Decisiones

- **Sí:** tablas `games` y `scores` en Supabase. Es el fin para el que SPEC 04 dejó la conexión lista y permite un ranking compartido entre jugadores.
- **No:** solo `localStorage`. El ranking sería por navegador, sin competencia real.
- **No:** híbrido Supabase + `localStorage`. SPEC 04 fijó "una sola fuente de verdad, error sin respaldo".
- **Sí:** `games` en la base como destino de la clave foránea; `GAMES` sigue en código con portadas y textos. Cambio mínimo en Home, Biblioteca y Detalle.
- **No:** `games` como catálogo completo. Obligaría a rehacer SPEC 01 y SPEC 02 y a gestionar portadas CSS desde datos.
- **Sí:** escritura solo mediante la función `submit_score` con `SECURITY DEFINER`, invocada desde una Server Action. Mantiene la regla de SPEC 04 (solo publishable key) y centraliza la validación en la base.
- **No:** `service_role` en el servidor. Revertiría SPEC 04 y añadiría un secreto que gestionar.
- **No:** `INSERT` directo desde el navegador con RLS. Más simple, pero depende solo de `CHECK` y es trivial de falsear.
- **Sí:** Server Action (patrón ya usado en `app/about/actions.ts`) en lugar de un Route Handler: la llamada viene de un componente cliente y no hace falta un endpoint público adicional.
- **Sí:** jugador identificado por `player_name`. Es lo único que existe sin auth; la colisión de nombres se acepta y se documenta.
- **Sí:** ranking global = suma de la mejor marca de cada jugador por juego. Premia jugar varios juegos y no se infla repitiendo uno.
- **No:** mejor puntaje individual de cualquier juego (mezcla escalas: Duelo Pixel ~24 contra Caída ~184.000) ni suma de todas las partidas (premia volumen, no habilidad).
- **Sí:** los 8 juegos simulados también guardan su puntaje (aleatorio). Permite probar rankings y global; los datos de esos juegos son por tanto ficticios hasta que sean jugables.
- **Sí:** `av_scores` deja de escribirse y no se migra. Datos de prueba sin valor.
- **Sí:** sin datos semilla y estados vacíos explícitos. No se mezclan datos inventados con reales.
- **Sí:** vistas (`game_ranking`, `global_ranking`, `game_stats`) con `security_invoker` en lugar de funciones RPC de lectura. Se consultan con el cliente normal y no añaden superficie de escritura.
- **Sí:** lecturas dinámicas en `<Suspense>`, sin `"use cache"`. Siempre frescas; la caché con etiquetas (`cacheTag` + `updateTag`) se deja como optimización futura.
- **Sí:** puntaje como `integer` con tope 9.999.999 y `CHECK` en la tabla. Acota abusos obvios sin necesitar un tope por juego.
- **Sí:** el Salón pide 50 filas por pestaña y muestra 10 para poder calcular "TU MEJOR MARCA" sin una consulta adicional; fuera del top 50 el bloque se omite.
- **Sí:** interfaces manuales en `lib/scores.ts`. Generar tipos queda para cuando haya más tablas.
- **Sí:** dividir el trabajo. Auth real, rate limit y Realtime van en specs aparte.

## Riesgos

| Riesgo                                                                        | Mitigación                                                                                                                                                                         |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sin auth cualquiera puede enviar puntajes o nombres falsos o ofensivos        | Validación en `submit_score` y `CHECK`; riesgo declarado y diferido a la spec de auth real, rate limit y moderación.                                                               |
| Un spammer llena `scores` o desplaza a otros del top                          | Fuera de alcance (rate limit). Las vistas solo cuentan la mejor marca por jugador, y el tope de 9.999.999 limita el daño.                                                          |
| `SECURITY DEFINER` mal configurado permite escalar privilegios                | `set search_path = ''`, referencias con esquema, `REVOKE EXECUTE` a `public` y revisión con `get_advisors` (el aviso de función ejecutable por `anon` es esperado y se documenta). |
| Datos ficticios de juegos simulados contaminan el ranking global              | Decisión explícita; se retirarán o filtrarán cuando cada juego sea real.                                                                                                           |
| Colisión de nombres (`INVITADO`) agrupa a jugadores distintos                 | Limitación asumida y documentada; se resuelve con auth.                                                                                                                            |
| Caché de rutas del cliente muestra el Salón sin la marca recién guardada      | El paso 1 revisa la guía; criterio de aceptación específico; ajuste (por ejemplo `updateTag`) registrado en Decisiones si hace falta.                                              |
| El MCP asigna su propia versión a la migración y el archivo local no coincide | El paso 2 renombra el archivo según `list_migrations`.                                                                                                                             |
| Aplicar migraciones al proyecto remoto es difícil de revertir                 | Se prueba con filas `TEST_*` que se borran al final; las migraciones son aditivas (sin `drop` de datos existentes, la base no tiene tablas).                                       |
| Supabase caído o sin variables rompe páginas que antes eran estáticas         | Las lecturas devuelven `null` y la UI degrada; criterio de aceptación sin variables.                                                                                               |
| Quitar `best`/`plays` de `GAMES` rompe consumidores no detectados             | Paso 8 posterior a adaptar las tarjetas; `tsc` y el criterio de `grep` los detectan.                                                                                               |

## Lo que **no** está en esta spec

- Autenticación real, anti-trampas, rate limit y moderación de nombres.
- Realtime y Edge Functions.
- Datos semilla y migración de `av_scores`.
- `games` como fuente completa del catálogo.
- Filtros por periodo, paginación y perfil de jugador.
- Convertir los juegos simulados en jugables y controles táctiles.
- Clave secreta o `service_role` y tipos generados.
- Tests automatizados.

Cada punto, si llega, va en su propia spec.
