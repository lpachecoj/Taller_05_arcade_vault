# SPEC NN — Juego SALTO ORBITAL (variante 1: anillos concéntricos) jugable en Arcade Vault

> **Status:** APROBADO game-jam (tema: "SALTO ORBITAL - ARCADE", variante 1 de 3)  
> **Depends on:** SPEC 01 (reproductor `GamePlayer`, `GAMES`, sesión), SPEC 02 (la Home usa `GAMES.slice(0, 6)`), SPEC 05 (patrón de motor y canvas), SPEC 06 (`games`, `scores`, `submit_score`, rankings), SPEC 07 (registro de juegos jugables)
> **Date:** 2026-12-07
> **Objective:** Crear desde cero SALTO ORBITAL (`salto-orbital`), un arcade de esquivar en cuatro órbitas concéntricas, como motor en `lib/` jugable en `/juegos/salto-orbital/jugar`, con HUD de React y leaderboard en Supabase.

## Por qué existe esta spec

El tema se interpreta de forma directa: una sonda gira sin parar alrededor de una estrella y lo único que decide el jugador es **en qué órbita estar**. Hay cuatro anillos concéntricos con asteroides que los recorren; se salta hacia fuera o hacia dentro para no chocar y para recoger esquirlas de luz.

Frente a las otras dos variantes: aquí hay una sola pantalla fija, la supervivencia es indefinida y el riesgo se elige (las órbitas interiores puntúan más y se recorren antes). No hay viaje entre planetas (variante 2) ni objetivo de completar anillos (variante 3).

El vault no tiene ningún juego `ARCADE` jugable de verdad. Desde SPEC 06 el leaderboard es genérico, así que solo hace falta sembrar la fila en `public.games`; el Salón y el Detalle ya iteran `GAMES`.

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents` (el motor solo corre en el navegador).

## Alcance

**Dentro:**

- Nuevo juego `salto-orbital` en `GAMES` (`lib/data.ts`), añadido **al final** del arreglo, y su portada CSS `cover-salto-orbital` en `app/globals.css`.
- Migración `supabase/migrations/<version>_juego_salto_orbital.sql` que inserta `salto-orbital` en `public.games`.
- Motor `lib/games/salto-orbital/engine.ts` (TypeScript, sin globals): sonda, anillos, asteroides, esquirlas, partículas, colisiones, puntuación, vidas, niveles y bucle con `requestAnimationFrame`.
- Componente cliente `components/games/salto-orbital-canvas.tsx` que crea el motor en `useEffect`, lo destruye al desmontar y expone pausa/reinicio.
- Registro de `salto-orbital` en `lib/games/registry.ts` (`startLives: 3`, `usesLives: true`, `usesLevel: true`).
- Canvas limpio: sin HUD, textos ni overlays de fin o pausa.
- Paleta neón con los tokens del vault y respaldo hexadecimal.
- Teclado: `↑` salta a la órbita exterior, `↓` salta a la interior.
- Resolución lógica 800×600, tamaño CSS fluido con proporción 4:3.
- Leaderboard: guardar desde el modal escribe en `scores` con `game_id = 'salto-orbital'`.

**Fuera de alcance (specs futuras):**

- Controles táctiles / móvil.
- Sonido, música, sprites e imágenes.
- Power-ups, escudos, jefes y cambio del sentido de giro.
- Reemplazar o modificar juegos mock.
- Cambios de esquema en Supabase.
- Convertir en jugables otros juegos.
- Tests automatizados.

## Modelo de datos

Entrada nueva en `GAMES` (misma interfaz `Juego`):

```ts
{
  id: "salto-orbital",
  title: "SALTO ORBITAL",
  short: "Salta de órbita en órbita y esquiva los asteroides.",
  long: "Tu sonda gira sin freno alrededor de una estrella. Con las flechas arriba y abajo saltas entre cuatro órbitas para esquivar asteroides y cazar esquirlas de luz: cuanto más cerca del centro, más valen.",
  cat: "ARCADE",
  cover: "cover-salto-orbital",
  color: "magenta",
}
```

Migración (el nombre de archivo usa la versión que registre la base):

```sql
-- Spec NN: alta del juego salto-orbital en public.games.
insert into public.games (id, title, cat, color) values
  ('salto-orbital', 'SALTO ORBITAL', 'ARCADE', 'magenta');
```

Motor (`lib/games/salto-orbital/engine.ts`), con el contrato común de `lib/games/types.ts` (`GameCallbacks`, `GameEngine`, `GameHandle`), sin redefinirlo:

```ts
export function createSaltoOrbitalEngine(
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
): GameEngine;
```

### Reglas

**Sonda.** Gira en sentido horario a velocidad angular `min(1.6 + 0.08 × (nivel − 1), 2.6)` rad/s. Empieza en el anillo 3 (contando desde dentro), arriba (ángulo −π/2).

**Salto.** `↑`/`↓` cambian un anillo; el radio se interpola linealmente en 0,18 s y la sonda sigue girando y puede chocar durante el salto. Se guarda como máximo una pulsación hecha en pleno salto y se ejecuta al aterrizar. En los anillos extremos la tecla hacia fuera del sistema no hace nada. Se ignora `event.repeat`.

**Asteroides.** Recorren un anillo; todos los de un mismo anillo comparten velocidad angular, así que no se solapan.

| Anillo (de dentro afuera) | Radio (px) | Sentido respecto a la sonda | Velocidad base (rad/s) | Multiplicador de esquirla |
| ------------------------- | ---------- | --------------------------- | ---------------------- | ------------------------- |
| 1                         | 80         | contrario                   | 0,50                   | ×4                        |
| 2                         | 135        | igual                       | 0,40                   | ×3                        |
| 3                         | 190        | contrario                   | 0,55                   | ×2                        |
| 4                         | 245        | igual                       | 0,35                   | ×1                        |

- Velocidad de cada anillo: `min(base + 0.07 × (nivel − 1), 1.4)` rad/s (siempre menor que la de la sonda).
- Cantidad total: `min(4 + nivel, 12)`, como máximo 3 por anillo.
- Alta: en el anillo con menos asteroides (empate: el más interior), en un ángulo al azar a 1,2 rad o más de la sonda y 0,8 rad o más de otro asteroide del anillo. Parpadea en contorno 1 s sin colisionar antes de volverse sólido.

**Colisión.** Radio del asteroide 11 px, de la sonda 8 px; hay choque si la distancia entre centros es menor que `(11 + 8) × 0.85`. Resta una vida, genera partículas y deja la sonda invulnerable y parpadeante 2 s en el mismo anillo. El asteroide no se destruye.

**Esquirlas.** Hay siempre una, fija, en un anillo distinto al de la sonda y al menos π/2 por delante. Al tocarla (distancia < 18 px) suma `100 × multiplicador del anillo` y aparece otra.

**Salto al límite.** Si al iniciar un salto hay un asteroide sólido del anillo de origen por delante a 45 px de arco o menos, suma `50 × nivel` y se emite un destello. Cada asteroide vuelve a dar esta bonificación solo cuando se ha alejado más de 120 px de arco.

**Supervivencia.** +10 puntos por cada segundo completo de juego activo.

**Nivel.** `floor(esquirlas recogidas / 6) + 1`, sin tope. **Vidas:** 3; no se ganan vidas extra.

**Fin.** Al perder la tercera vida. Se emite `onLives(0)` y `onGameOver` una sola vez, y se cancela el bucle; `restart()` programa un único bucle nuevo.

### Constantes

```ts
const W = 800,
  H = 600,
  CENTER_X = 400,
  CENTER_Y = 300,
  MAX_DT = 0.05;
const RING_RADII = [80, 135, 190, 245];
const RING_DIR = [-1, 1, -1, 1]; // la sonda es +1
const RING_BASE_SPEED = [0.5, 0.4, 0.55, 0.35];
const RING_MULT = [4, 3, 2, 1];
const SHIP_BASE_SPEED = 1.6,
  SHIP_SPEED_STEP = 0.08,
  SHIP_MAX_SPEED = 2.6;
const ROCK_SPEED_STEP = 0.07,
  ROCK_MAX_SPEED = 1.4,
  ROCK_MAX = 12,
  ROCKS_PER_RING = 3;
const JUMP_TIME = 0.18,
  SHIP_R = 8,
  ROCK_R = 11,
  HIT_FACTOR = 0.85;
const START_LIVES = 3,
  INVULNERABLE_TIME = 2,
  ROCK_WARNING_TIME = 1;
const SHARD_POINTS = 100,
  SHARDS_PER_LEVEL = 6,
  SHARD_PICK_DIST = 18;
const EDGE_ARC = 45,
  EDGE_REARM_ARC = 120,
  EDGE_POINTS = 50,
  SURVIVAL_POINTS = 10;
```

Colores: sonda `--cyan`, asteroides `--magenta`, esquirla `--yellow`, destello de salto al límite `--green`; anillos en trazo tenue, estrella central con `shadowBlur`, fondo `#05050f`. Los asteroides son polígonos irregulares cuya forma se genera al darlos de alta.

### Convenciones

- Sin variables globales: el estado vive dentro de `createSaltoOrbitalEngine`.
- Los callbacks solo se invocan cuando el valor cambia; los iniciales se emiten en `start` y `restart`.
- Colores leídos una vez con `getComputedStyle(document.documentElement)`, con respaldo hexadecimal.
- `Math.random()` solo dentro del motor.
- Listeners en `window`, añadidos en `start()` y quitados en `stop()`; se ignoran los de `input`, `textarea` o `select`, y en pausa o fin.
- `preventDefault()` en `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight` y `Space` solo con el juego activo.
- `setPaused` y `restart` reinician `lastTime`; todos los temporizadores avanzan con `dt`, nunca con `setTimeout`.

### `GamePlayer` (sin cambios de código)

| Elemento                         | Comportamiento                                               |
| -------------------------------- | ------------------------------------------------------------ |
| Puntuación, vidas, nivel del HUD | Vienen de `onScore`, `onLives`, `onLevel`                    |
| PAUSA / REANUDAR                 | `setPaused(paused \|\| over)` del handle                     |
| FIN                              | Congela la partida y abre el modal con el puntaje actual     |
| Fin de partida                   | `onGameOver` abre el modal, una vez                          |
| JUGAR DE NUEVO                   | `restart()` y reinicia puntaje, vidas, nivel, `saved`, error |
| GUARDAR PUNTUACIÓN               | `submitScore({ game: "salto-orbital", score, name })`        |

## Plan de implementación

Cada paso deja la app compilando y ejecutable (`npm run dev`).

1. Leer en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents`, y `.claude/skills/nuevo-juego/contrato-motor.md`.
2. Añadir `salto-orbital` al final de `GAMES` y `.cover-salto-orbital` en `app/globals.css` (estrella central, cuatro anillos finos, rocas magenta y una sonda cyan con estela). Comprobar `/games`, `/juegos/salto-orbital`, `/salon` y que la Home no cambia.
3. Crear la migración, aplicarla con el MCP de Supabase (`apply_migration`), renombrar el archivo según `list_migrations` y verificar que `games` tiene 12 filas.
4. Crear `lib/games/salto-orbital/engine.ts` con anillos, sonda, salto y bucle. Verificar con `npx tsc --noEmit`.
5. Añadir al motor asteroides, colisiones, vidas, esquirlas, puntuación, niveles y fin.
6. Crear `components/games/salto-orbital-canvas.tsx` (800×600 lógicos, `aspect-ratio: 4 / 3`, `stop()` en la limpieza) y registrarlo en `lib/games/registry.ts`.
7. Ajustar `.crt-screen` solo si el canvas no cabe a 375, 768 y 1280 px.
8. Verificación manual (controles, pausa, FIN, fin por vidas, guardado, Salón, Detalle, reinicio, salir y volver), `npm run build` y `npm run lint`. Actualizar los criterios de specs previas con recuentos y borrar las filas de prueba (`delete from public.scores where player_name like 'TEST\_%'`).

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` terminan sin errores.
- [ ] `GAMES` tiene 12 entradas, `salto-orbital` es la última y `/games` muestra 12 tarjetas; el chip "ARCADE" deja 6 (FROGGER ya incluido).
- [ ] La Home muestra las mismas 6 mini-tarjetas de antes.
- [ ] `/juegos/salto-orbital` y `/juegos/salto-orbital/jugar` responden 200 y la tarjeta usa `cover-salto-orbital`.
- [ ] `public.games` tiene 12 filas e incluye `('salto-orbital', 'SALTO ORBITAL', 'ARCADE', 'magenta')`.
- [ ] El reproductor muestra un `<canvas>` de 800×600 lógicos y el puntaje no usa la simulación.
- [ ] `↑` salta una órbita hacia fuera y `↓` una hacia dentro; en los extremos no ocurre nada y la página no se desplaza.
- [ ] Mantener pulsada una flecha produce un solo salto; una pulsación durante el salto se ejecuta al aterrizar.
- [ ] La sonda gira sola y los anillos 1 y 3 giran en sentido contrario a ella; los anillos 2 y 4, en el mismo.
- [ ] Chocar resta una vida y da 2 s de invulnerabilidad parpadeante.
- [ ] Un asteroide nuevo parpadea 1 s sin causar daño.
- [ ] Una esquirla suma 400, 300, 200 o 100 según el anillo (de dentro afuera) y aparece otra en un anillo distinto.
- [ ] Saltar con un asteroide delante a 45 px de arco o menos suma `50 × nivel`, una sola vez por acercamiento.
- [ ] El puntaje sube 10 por segundo de juego activo y no sube en pausa.
- [ ] Cada 6 esquirlas sube el nivel; aumentan las velocidades y el número de asteroides hasta 12.
- [ ] La partida empieza con 3 vidas y nivel 01, y termina al perder la tercera.
- [ ] El canvas usa los colores neón y no dibuja textos ni HUD.
- [ ] PAUSA congela todo (incluidos los temporizadores) y REANUDAR continúa sin saltos.
- [ ] El modal "FIN DEL JUEGO" se abre una sola vez al terminar; "FIN" lo abre con el puntaje actual.
- [ ] En el modal se puede escribir el nombre, con espacios, sin que el juego reaccione.
- [ ] Al guardar aparece `▸ PUNTUACIÓN GUARDADA_` y hay una fila en `scores` con `game_id = 'salto-orbital'`.
- [ ] La marca aparece en `/juegos/salto-orbital` y en `/salon` (pestaña propia y GLOBAL); el Salón muestra GLOBAL más 12 pestañas.
- [ ] "JUGAR DE NUEVO" deja puntaje 0, 3 vidas, nivel 01 y 5 asteroides, sin velocidad duplicada.
- [ ] Al salir de la ruta no quedan `requestAnimationFrame` ni listeners; en Strict Mode no hay juego duplicado.
- [ ] A 375 px no hay scroll horizontal y se mantiene 4:3.
- [ ] `asteroids` y `torre-neon` funcionan igual y `bloque-buster` sigue simulado.
- [ ] La consola no muestra errores de hidratación en las rutas del juego, `/games` ni `/salon`.
- [ ] Los criterios de specs previas que citan 10 juegos quedan actualizados.
- [ ] No quedan filas de prueba en `scores`.

## Decisiones

- **Sí:** se implementa solo una de las 3 variantes de la game jam; las otras se descartan.
- **Sí:** juego nuevo al final de `GAMES`; no se reutiliza ningún mock.
- **Sí:** categoría `ARCADE` (pedida en el tema) y color `magenta`, que ningún `ARCADE` usa.
- **Sí:** giro automático y solo dos teclas. El juego es decidir cuándo y hacia dónde saltar.
- **Sí:** los saltos son de un anillo y pueden chocar en vuelo; un salto invulnerable quitaría el riesgo.
- **Sí:** multiplicador mayor en las órbitas interiores, para que quedarse fuera no sea la estrategia óptima.
- **Sí:** el nivel depende de las esquirlas, no del tiempo; quien arriesga avanza antes.
- **Sí:** HUD de React, canvas sin textos, sin sonido, assets ni controles táctiles.
- **Sí:** solo una migración de datos; el leaderboard de SPEC 06 ya es genérico.

## Riesgos

| Riesgo                                                    | Mitigación                                                                                                            |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Con 12 asteroides puede formarse una situación sin salida | Máximo 3 por anillo, alta lejos de la sonda e invulnerabilidad tras el golpe; verificar jugando en nivel 8 o superior |
| Acumular supervivencia sin arriesgar                      | 10 puntos por segundo es poco frente a las esquirlas                                                                  |
| Farmear el salto al límite                                | Rearme por asteroide a 120 px de arco                                                                                 |
| Superar el tope de 9 999 999 de `submit_score`            | Inalcanzable en la práctica; el motor limita el puntaje a ese valor                                                   |
| Strict Mode duplica bucle y listeners                     | `stop()` en la limpieza del efecto                                                                                    |
| `dt` grande al volver a la pestaña                        | Tope de 50 ms y reinicio de `lastTime`                                                                                |
| Migración sobre el proyecto remoto                        | Solo un `insert` aditivo                                                                                              |

## Lo que **no** está en esta spec

- Controles táctiles y soporte móvil real.
- Sonido, música y assets gráficos.
- Power-ups, escudos o jefes.
- Cambios de esquema en Supabase, auth real, anti-trampas y rate limit.
- Modificar juegos mock u otros juegos jugables.
- Tests automatizados.

Cada punto, si llega, va en su propia spec.
