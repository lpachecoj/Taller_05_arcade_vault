# SPEC NN — Juego SALTO ORBITAL (variante 2: cadena de planetas) jugable en Arcade Vault

> **Status:** Propuesta game-jam (tema: "SALTO ORBITAL - ARCADE", variante 2 de 3)
> **Depends on:** SPEC 01 (reproductor `GamePlayer`, `GAMES`, sesión), SPEC 02 (la Home usa `GAMES.slice(0, 6)`), SPEC 05 (patrón de motor y canvas), SPEC 06 (`games`, `scores`, `submit_score`, rankings), SPEC 07 (registro de juegos jugables)
> **Date:** 2026-12-07
> **Objective:** Crear desde cero SALTO ORBITAL (`salto-orbital`), un arcade de ascenso en el que una sonda se lanza de planeta en planeta esquivando asteroides en sus órbitas, como motor en `lib/` jugable en `/juegos/salto-orbital/jugar`, con HUD de React y leaderboard en Supabase.

## Por qué existe esta spec

El tema se interpreta como un **viaje**: cada planeta tiene dos órbitas (interior y exterior) con asteroides. El jugador salta entre las dos para no chocar y, cuando la tangente apunta al planeta siguiente, se lanza hacia él. El planeta que ocupa se derrumba, así que no puede esperar indefinidamente.

Frente a las otras dos variantes: aquí la pantalla avanza hacia arriba sin fin, la habilidad central es la puntería en el momento del lanzamiento y un solo error acaba la partida. La variante 1 es supervivencia en una pantalla fija y la 3 consiste en completar anillos.

Desde SPEC 06 el leaderboard es genérico, así que solo hace falta sembrar la fila en `public.games`; el Salón y el Detalle ya iteran `GAMES`.

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents` (el motor solo corre en el navegador).

## Alcance

**Dentro:**

- Nuevo juego `salto-orbital` en `GAMES` (`lib/data.ts`), añadido **al final** del arreglo, y su portada CSS `cover-salto-orbital` en `app/globals.css`.
- Migración `supabase/migrations/<version>_juego_salto_orbital.sql` que inserta `salto-orbital` en `public.games`.
- Motor `lib/games/salto-orbital/engine.ts` (TypeScript, sin globals): sonda, planetas, órbitas, asteroides, cámara, vuelo y captura, derrumbe, combo, partículas y bucle con `requestAnimationFrame`.
- Componente cliente `components/games/salto-orbital-canvas.tsx` que crea el motor en `useEffect`, lo destruye al desmontar y expone pausa/reinicio.
- Registro de `salto-orbital` en `lib/games/registry.ts` (`startLives: 0`, `usesLives: false`, `usesLevel: true`).
- Canvas limpio: sin HUD, textos ni overlays de fin o pausa. Derrumbe y combo se dibujan como formas.
- Paleta neón con los tokens del vault y respaldo hexadecimal.
- Teclado: `↑` órbita exterior, `↓` órbita interior, `Espacio` lanzarse.
- Resolución lógica 800×600, tamaño CSS fluido con proporción 4:3.
- Leaderboard: guardar desde el modal escribe en `scores` con `game_id = 'salto-orbital'`.

**Fuera de alcance (specs futuras):**

- Controles táctiles / móvil.
- Sonido, música, sprites e imágenes.
- Gravedad simulada, corrección en vuelo, power-ups y bifurcaciones de ruta.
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
  short: "Lánzate de planeta en planeta entre asteroides.",
  long: "Cambia de órbita con las flechas para esquivar asteroides y pulsa espacio cuando la tangente apunte al siguiente planeta. No te entretengas: cada mundo se derrumba bajo tu órbita.",
  cat: "ARCADE",
  cover: "cover-salto-orbital",
  color: "yellow",
}
```

Migración (el nombre de archivo usa la versión que registre la base):

```sql
-- Spec NN: alta del juego salto-orbital en public.games.
insert into public.games (id, title, cat, color) values
  ('salto-orbital', 'SALTO ORBITAL', 'ARCADE', 'yellow');
```

Motor (`lib/games/salto-orbital/engine.ts`), con el contrato común de `lib/games/types.ts` (`GameCallbacks`, `GameEngine`, `GameHandle`), sin redefinirlo:

```ts
export function createSaltoOrbitalEngine(
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
): GameEngine;
```

### Reglas

**Planetas.** El primero está en x = 400. Cada siguiente está 190 px más arriba y desplazado en horizontal entre 60 y 220 px respecto al anterior, con x dentro de [150, 650] (si el lado elegido se sale, se usa el otro). Cada planeta tiene radio 20 y órbitas de radio 48 (interior) y 76 (exterior).

**Órbita.** La sonda gira a `min(2.4 + 0.12 × (nivel − 1), 3.6)` rad/s. Empieza en la órbita exterior del primer planeta, en sentido horario.

**Salto de órbita.** `↑`/`↓` cambian entre interior y exterior interpolando el radio en 0,15 s; se puede chocar durante el cambio. Se ignora `event.repeat` y las pulsaciones durante el cambio.

**Lanzamiento.** `Espacio` en órbita lanza la sonda en línea recta por la tangente a 420 px/s. En vuelo no hay control.

**Captura.** Solo captura el planeta siguiente: si la sonda llega a `76 + margen` px o menos de su centro, queda en órbita. `margen = max(4, 14 − 2 × (nivel − 1))`. El radio pasa a 76 en 0,15 s y el sentido de giro es el del producto vectorial entre posición relativa y velocidad. Tras capturar hay 0,5 s de invulnerabilidad (parpadeo). El planeta anterior se desvanece.

**Cámara.** Al capturar, se desplaza suavemente (0,4 s) hasta dejar el planeta actual en y = 430. Durante el vuelo no se mueve.

**Asteroides.** Orbitan los planetas (el primero no tiene). Cantidad por planeta según el nivel en el que se genera: 1 en niveles 1–2, 2 en niveles 3–5 y 3 desde el 6. Con 1, en una órbita al azar; con 2, uno en cada una; con 3, dos en la exterior (separados π rad) y uno en la interior. Cada órbita tiene un sentido al azar y velocidad `min(0.6..1.2 al azar + 0.08 × (nivel − 1), 2.0)` rad/s. Se dibujan y mueven desde que el planeta es visible.

**Colisión.** Radio de asteroide 9 px, de sonda 7 px; choque si la distancia es menor que `(9 + 7) × 0.85`. Se comprueba contra los asteroides del planeta de origen y del destino, en órbita y en vuelo.

**Derrumbe.** Desde la captura, cada planeta (salvo el primero) dura `max(5, 9 − 0.5 × (nivel − 1))` s. Un arco alrededor del núcleo se consume; el último 30 % parpadea. Al agotarse, la partida termina.

**Puntuación.** Al capturar un planeta: `100 × combo + 10 × segundos enteros que quedaban` en el planeta abandonado (0 para el primero). Si el lanzamiento se hizo 3 s o menos después de llegar a ese planeta, `combo` sube 1 antes de sumar (máximo 5); si no, vuelve a 1. El combo se dibuja como puntos (de 1 a 5) bajo el planeta actual.

**Nivel.** `floor(planetas capturados / 8) + 1`. **Vidas:** no hay; el HUD muestra `—` y nunca se llama `onLives`.

**Fin.** Por chocar, agotarse el derrumbe o salir la sonda del canvas en vuelo. `onGameOver` se llama una sola vez y se cancela el bucle; `restart()` programa un único bucle nuevo.

### Constantes

```ts
const W = 800,
  H = 600,
  MAX_DT = 0.05;
const PLANET_R = 20,
  ORBIT_INNER = 48,
  ORBIT_OUTER = 76;
const PLANET_GAP_Y = 190,
  SHIFT_MIN = 60,
  SHIFT_MAX = 220,
  X_MIN = 150,
  X_MAX = 650;
const SHIP_BASE_SPEED = 2.4,
  SHIP_SPEED_STEP = 0.12,
  SHIP_MAX_SPEED = 3.6;
const FLIGHT_SPEED = 420,
  ORBIT_CHANGE_TIME = 0.15,
  CAMERA_TIME = 0.4,
  ANCHOR_Y = 430;
const CAPTURE_MARGIN = 14,
  CAPTURE_MARGIN_STEP = 2,
  CAPTURE_MARGIN_MIN = 4,
  GRACE_TIME = 0.5;
const SHIP_R = 7,
  ROCK_R = 9,
  HIT_FACTOR = 0.85,
  ROCK_SPEED_STEP = 0.08,
  ROCK_MAX_SPEED = 2.0;
const COLLAPSE_BASE = 9,
  COLLAPSE_STEP = 0.5,
  COLLAPSE_MIN = 5;
const CAPTURE_POINTS = 100,
  TIME_POINTS = 10,
  COMBO_WINDOW = 3,
  COMBO_MAX = 5;
const PLANETS_PER_LEVEL = 8;
```

Colores: sonda `--cyan`, planetas `--yellow`, asteroides `--magenta`, combo y destello de captura `--green`; órbitas en trazo tenue, fondo `#05050f` con estrellas, `shadowBlur` para el brillo.

### Convenciones

- Sin variables globales: el estado vive dentro de `createSaltoOrbitalEngine`.
- Los callbacks solo se invocan cuando el valor cambia; los iniciales se emiten en `start` y `restart`.
- Colores leídos una vez con `getComputedStyle(document.documentElement)`, con respaldo hexadecimal.
- `Math.random()` solo dentro del motor.
- Listeners en `window`, añadidos en `start()` y quitados en `stop()`; se ignoran los de `input`, `textarea` o `select`, y en pausa o fin.
- `preventDefault()` en `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight` y `Space` solo con el juego activo.
- `setPaused` y `restart` reinician `lastTime`; todos los temporizadores avanzan con `dt`.
- La captura y las colisiones en vuelo se comprueban en subpasos de 4 px como máximo, para no atravesar nada.

### `GamePlayer` (sin cambios de código)

| Elemento                         | Comportamiento                                           |
| -------------------------------- | -------------------------------------------------------- |
| Puntuación, vidas, nivel del HUD | Vienen de `onScore` y `onLevel`; Vidas muestra `—`       |
| PAUSA / REANUDAR                 | `setPaused(paused \|\| over)` del handle                 |
| FIN                              | Congela la partida y abre el modal con el puntaje actual |
| Fin de partida                   | `onGameOver` abre el modal, una vez                      |
| JUGAR DE NUEVO                   | `restart()` y reinicia puntaje, nivel, `saved`, error    |
| GUARDAR PUNTUACIÓN               | `submitScore({ game: "salto-orbital", score, name })`    |

## Plan de implementación

Cada paso deja la app compilando y ejecutable (`npm run dev`).

1. Leer en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents`, y `.claude/skills/nuevo-juego/contrato-motor.md`.
2. Añadir `salto-orbital` al final de `GAMES` y `.cover-salto-orbital` en `app/globals.css` (tres planetas amarillos en escalera, trayectoria punteada cyan y rocas magenta). Comprobar `/games`, `/juegos/salto-orbital`, `/salon` y que la Home no cambia.
3. Crear la migración, aplicarla con el MCP de Supabase (`apply_migration`), renombrar el archivo según `list_migrations` y verificar que `games` tiene 11 filas.
4. Crear `lib/games/salto-orbital/engine.ts` con planetas, órbita, cambio de órbita, lanzamiento, captura y cámara. Verificar con `npx tsc --noEmit`.
5. Añadir asteroides, colisiones, derrumbe, puntuación, combo, niveles y fin.
6. Crear `components/games/salto-orbital-canvas.tsx` (800×600 lógicos, `aspect-ratio: 4 / 3`, `stop()` en la limpieza) y registrarlo en `lib/games/registry.ts`.
7. Ajustar `.crt-screen` solo si el canvas no cabe a 375, 768 y 1280 px.
8. Verificación manual (controles, pausa, FIN, tres causas de fin, guardado, Salón, Detalle, reinicio, salir y volver), `npm run build` y `npm run lint`. Actualizar los criterios de specs previas con recuentos y borrar las filas de prueba (`delete from public.scores where player_name like 'TEST\_%'`).

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` terminan sin errores.
- [ ] `GAMES` tiene 11 entradas, `salto-orbital` es la última y `/games` muestra 11 tarjetas; el chip "ARCADE" deja 5.
- [ ] La Home muestra las mismas 6 mini-tarjetas de antes.
- [ ] `/juegos/salto-orbital` y `/juegos/salto-orbital/jugar` responden 200 y la tarjeta usa `cover-salto-orbital`.
- [ ] `public.games` tiene 11 filas e incluye `('salto-orbital', 'SALTO ORBITAL', 'ARCADE', 'yellow')`.
- [ ] El reproductor muestra un `<canvas>` de 800×600 lógicos y el puntaje no usa la simulación.
- [ ] `↑`/`↓` cambian entre órbita exterior e interior y `Espacio` lanza por la tangente; la página no se desplaza.
- [ ] En vuelo ninguna tecla altera la trayectoria.
- [ ] La sonda queda en órbita al pasar a `76 + margen` px o menos del planeta siguiente y la cámara sube.
- [ ] Tras capturar, la sonda es invulnerable 0,5 s.
- [ ] Chocar con un asteroide, agotar el derrumbe o salir del canvas termina la partida.
- [ ] El primer planeta no tiene asteroides ni derrumbe.
- [ ] El arco de derrumbe se consume en `max(5, 9 − 0.5 × (nivel − 1))` s y parpadea al final.
- [ ] Capturar suma `100 × combo + 10 × segundos restantes`; el combo sube con lanzamientos en 3 s o menos, llega a 5 y vuelve a 1 si se tarda más.
- [ ] Cada 8 capturas sube el nivel, la sonda gira más rápido y el margen de captura se reduce hasta 4 px.
- [ ] Los planetas generados en niveles 1–2, 3–5 y 6 o más tienen 1, 2 y 3 asteroides.
- [ ] Vidas muestra `—` y el nivel empieza en 01.
- [ ] El canvas usa los colores neón y no dibuja textos ni HUD.
- [ ] PAUSA congela todo (incluido el derrumbe) y REANUDAR continúa sin saltos.
- [ ] El modal "FIN DEL JUEGO" se abre una sola vez al terminar; "FIN" lo abre con el puntaje actual.
- [ ] En el modal se puede escribir el nombre, con espacios, sin que el juego reaccione.
- [ ] Al guardar aparece `▸ PUNTUACIÓN GUARDADA_` y hay una fila en `scores` con `game_id = 'salto-orbital'`.
- [ ] La marca aparece en `/juegos/salto-orbital` y en `/salon` (pestaña propia y GLOBAL); el Salón muestra GLOBAL más 11 pestañas.
- [ ] "JUGAR DE NUEVO" deja puntaje 0, nivel 01, combo 1 y una cadena de planetas nueva.
- [ ] Al salir de la ruta no quedan `requestAnimationFrame` ni listeners; en Strict Mode no hay juego duplicado.
- [ ] A 375 px no hay scroll horizontal y se mantiene 4:3.
- [ ] `asteroids` y `torre-neon` funcionan igual y `bloque-buster` sigue simulado.
- [ ] La consola no muestra errores de hidratación en las rutas del juego, `/games` ni `/salon`.
- [ ] Los criterios de specs previas que citan 10 juegos quedan actualizados.
- [ ] No quedan filas de prueba en `scores`.

## Decisiones

- **Sí:** se implementa solo una de las 3 variantes de la game jam; las otras se descartan.
- **Sí:** juego nuevo al final de `GAMES`; no se reutiliza ningún mock.
- **Sí:** categoría `ARCADE` (pedida en el tema) y color `yellow`.
- **Sí:** dos órbitas por planeta, para que esquivar siga siendo saltar de órbita y no solo elegir cuándo lanzarse.
- **Sí:** sin vidas. Las partidas son cortas y el reinicio es inmediato.
- **Sí:** trayectoria recta sin gravedad; es predecible y más fácil de ajustar.
- **Sí:** derrumbe para impedir esperar indefinidamente el momento perfecto.
- **Sí:** HUD de React, canvas sin textos, sin sonido, assets ni controles táctiles.
- **Sí:** solo una migración de datos; el leaderboard de SPEC 06 ya es genérico.

## Riesgos

| Riesgo                                                     | Mitigación                                                                             |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Ventana de lanzamiento demasiado estrecha en niveles altos | Margen mínimo de 4 px y velocidad topada en 3,6 rad/s; verificar en nivel 6 o superior |
| Asteroide encima del punto de captura                      | 0,5 s de invulnerabilidad                                                              |
| Combinación de asteroides y derrumbe sin salida            | Dos órbitas, al menos una vuelta completa antes del derrumbe                           |
| La sonda atraviesa un asteroide en vuelo                   | Subpasos de 4 px                                                                       |
| Superar el tope de 9 999 999 de `submit_score`             | Inalcanzable en la práctica; el motor limita el puntaje a ese valor                    |
| Strict Mode duplica bucle y listeners                      | `stop()` en la limpieza del efecto                                                     |
| `Espacio` activa un botón enfocado                         | `preventDefault` y foco devuelto al juego                                              |
| Migración sobre el proyecto remoto                         | Solo un `insert` aditivo                                                               |

## Lo que **no** está en esta spec

- Controles táctiles y soporte móvil real.
- Sonido, música y assets gráficos.
- Gravedad, bifurcaciones y power-ups.
- Cambios de esquema en Supabase, auth real, anti-trampas y rate limit.
- Modificar juegos mock u otros juegos jugables.
- Tests automatizados.

Cada punto, si llega, va en su propia spec.
