# SPEC NN — Juego SALTO ORBITAL (variante 3: restaurar anillos) jugable en Arcade Vault

> **Status:** Propuesta game-jam (tema: "SALTO ORBITAL - ARCADE", variante 3 de 3)
> **Depends on:** SPEC 01 (reproductor `GamePlayer`, `GAMES`, sesión), SPEC 02 (la Home usa `GAMES.slice(0, 6)`), SPEC 05 (patrón de motor y canvas), SPEC 06 (`games`, `scores`, `submit_score`, rankings), SPEC 07 (registro de juegos jugables)
> **Date:** 2026-12-07
> **Objective:** Crear desde cero SALTO ORBITAL (`salto-orbital`), un arcade en el que se saltan órbitas y se invierte el giro para encender todos sus tramos esquivando asteroides, como motor en `lib/` jugable en `/juegos/salto-orbital/jugar`, con HUD de React y leaderboard en Supabase.

## Por qué existe esta spec

El tema se interpreta como una **reparación**: tres órbitas apagadas rodean un núcleo. Al recorrerlas, la sonda enciende sus tramos; cuando todos brillan, se pasa de nivel. Los asteroides obligan a saltar de órbita o invertir el giro, y cada golpe apaga parte del trabajo.

Frente a las otras dos variantes: hay un objetivo por nivel, un reloj y una tecla para invertir el sentido, así que se planifica una ruta además de esquivar. La variante 1 es supervivencia sin objetivo de recorrido y la 2 es un ascenso de planeta en planeta.

Desde SPEC 06 el leaderboard es genérico, así que solo hace falta sembrar la fila en `public.games`; el Salón y el Detalle ya iteran `GAMES`.

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents` (el motor solo corre en el navegador).

## Alcance

**Dentro:**

- Nuevo juego `salto-orbital` en `GAMES` (`lib/data.ts`), añadido **al final** del arreglo, y su portada CSS `cover-salto-orbital` en `app/globals.css`.
- Migración `supabase/migrations/<version>_juego_salto_orbital.sql` que inserta `salto-orbital` en `public.games`.
- Motor `lib/games/salto-orbital/engine.ts` (TypeScript, sin globals): sonda, anillos con tramos, asteroides, reloj, transición de nivel, partículas, colisiones y bucle con `requestAnimationFrame`.
- Componente cliente `components/games/salto-orbital-canvas.tsx` que crea el motor en `useEffect`, lo destruye al desmontar y expone pausa/reinicio.
- Registro de `salto-orbital` en `lib/games/registry.ts` (`startLives: 3`, `usesLives: true`, `usesLevel: true`).
- Canvas limpio: sin HUD, textos ni overlays de fin o pausa. El reloj y la recarga se dibujan como arcos.
- Paleta neón con los tokens del vault y respaldo hexadecimal.
- Teclado: `↑` órbita exterior, `↓` órbita interior, `Espacio` invertir el giro.
- Resolución lógica 800×600, tamaño CSS fluido con proporción 4:3.
- Leaderboard: guardar desde el modal escribe en `scores` con `game_id = 'salto-orbital'`.

**Fuera de alcance (specs futuras):**

- Controles táctiles / móvil.
- Sonido, música, sprites e imágenes.
- Power-ups, jefes y disposiciones de anillos distintas por nivel.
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
  short: "Enciende las órbitas sin chocar con los asteroides.",
  long: "Salta entre tres órbitas apagadas con las flechas e invierte tu giro con espacio. Enciende cada tramo antes de que se cierre el reloj: un golpe contra un asteroide apaga parte de lo conseguido.",
  cat: "ARCADE",
  cover: "cover-salto-orbital",
  color: "cyan",
}
```

Migración (el nombre de archivo usa la versión que registre la base):

```sql
-- Spec NN: alta del juego salto-orbital en public.games.
insert into public.games (id, title, cat, color) values
  ('salto-orbital', 'SALTO ORBITAL', 'ARCADE', 'cyan');
```

Motor (`lib/games/salto-orbital/engine.ts`), con el contrato común de `lib/games/types.ts` (`GameCallbacks`, `GameEngine`, `GameHandle`), sin redefinirlo:

```ts
export function createSaltoOrbitalEngine(
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
): GameEngine;
```

### Reglas

**Anillos.** Centrados en (400, 300).

| Anillo (de dentro afuera) | Radio (px) | Tramos | Giro de sus asteroides |
| ------------------------- | ---------- | ------ | ---------------------- |
| 1                         | 100        | 12     | horario                |
| 2                         | 165        | 18     | antihorario            |
| 3                         | 230        | 24     | horario                |

**Sonda.** Gira a `min(1.7 + 0.08 × (nivel − 1), 2.5)` rad/s. Empieza en el anillo 3, arriba (ángulo −π/2), en sentido horario.

**Salto.** `↑`/`↓` cambian un anillo interpolando el radio en 0,18 s; se puede chocar en vuelo. Se guarda una pulsación hecha durante el salto. Se ignora `event.repeat`.

**Inversión.** `Espacio` invierte el sentido de giro, con recarga de 0,6 s dibujada como un arco pequeño alrededor de la sonda.

**Tramos.** Al entrar la sonda (aterrizada, no en salto) en un tramo apagado de su anillo, lo enciende. Un anillo con todos sus tramos encendidos queda **sellado** y ya no se apaga.

**Asteroides.** Cantidad `min(2 + nivel, 9)`, máximo 3 por anillo; los de un mismo anillo comparten velocidad `min(0.4 + 0.07 × (nivel − 1), 1.3)` rad/s. Al empezar un nivel se reparten empezando por el anillo exterior, a 1,2 rad o más de la sonda y 0,8 rad o más entre sí, y parpadean 1 s sin colisionar.

**Colisión.** Radio de asteroide 11 px, de sonda 8 px; choque si la distancia es menor que `(11 + 8) × 0.85`. Resta una vida, apaga los 3 tramos encendidos más cercanos del anillo actual (salvo si está sellado), rompe la racha y da 2 s de invulnerabilidad.

**Reloj.** 45 s por nivel, dibujado como un arco alrededor del núcleo; en los últimos 8 s parpadea. Si llega a 0 se pierde una vida y el reloj vuelve a 45 s; los tramos se conservan.

**Puntuación.**

- Tramo encendido: `10 × nivel × racha`. La `racha` empieza en 1 y sube 1 cada 12 tramos encendidos sin chocar (máximo 4). Vuelve a 1 al chocar o al vencer el reloj.
- Anillo sellado: `500 × nivel`.
- Nivel completado: `20 × nivel × segundos enteros restantes`.

Un tramo reencendido tras un golpe vuelve a puntuar. La racha se dibuja como 1 a 4 puntos dentro del núcleo.

**Nivel.** Al sellar los 3 anillos hay una transición de 1,2 s (destello, sin colisiones ni control) y empieza el siguiente con todo apagado, reloj completo y la sonda donde está. **Vidas:** 3, sin vidas extra.

**Fin.** Al perder la tercera vida, por choque o por reloj. Se emite `onLives(0)` y `onGameOver` una sola vez, y se cancela el bucle; `restart()` programa un único bucle nuevo.

### Constantes

```ts
const W = 800,
  H = 600,
  CENTER_X = 400,
  CENTER_Y = 300,
  MAX_DT = 0.05;
const RING_RADII = [100, 165, 230];
const RING_SEGMENTS = [12, 18, 24];
const RING_ROCK_DIR = [1, -1, 1]; // 1 = horario
const SHIP_BASE_SPEED = 1.7,
  SHIP_SPEED_STEP = 0.08,
  SHIP_MAX_SPEED = 2.5;
const ROCK_BASE_SPEED = 0.4,
  ROCK_SPEED_STEP = 0.07,
  ROCK_MAX_SPEED = 1.3;
const ROCK_MAX = 9,
  ROCKS_PER_RING = 3,
  ROCK_WARNING_TIME = 1;
const JUMP_TIME = 0.18,
  REVERSE_COOLDOWN = 0.6,
  SHIP_R = 8,
  ROCK_R = 11,
  HIT_FACTOR = 0.85;
const START_LIVES = 3,
  INVULNERABLE_TIME = 2,
  SEGMENTS_LOST = 3;
const LEVEL_TIME = 45,
  TIME_WARNING = 8,
  TRANSITION_TIME = 1.2;
const SEGMENT_POINTS = 10,
  SEGMENTS_PER_STREAK = 12,
  STREAK_MAX = 4;
const RING_POINTS = 500,
  TIME_POINTS = 20;
```

Colores: sonda `--yellow`, tramos encendidos `--cyan`, anillos sellados `--green`, asteroides `--magenta`; tramos apagados en trazo tenue, fondo `#05050f`, `shadowBlur` para el brillo.

### Convenciones

- Sin variables globales: el estado vive dentro de `createSaltoOrbitalEngine`.
- Los callbacks solo se invocan cuando el valor cambia; los iniciales se emiten en `start` y `restart`.
- Colores leídos una vez con `getComputedStyle(document.documentElement)`, con respaldo hexadecimal.
- `Math.random()` solo dentro del motor.
- Listeners en `window`, añadidos en `start()` y quitados en `stop()`; se ignoran los de `input`, `textarea` o `select`, y en pausa o fin.
- `preventDefault()` en `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight` y `Space` solo con el juego activo.
- `setPaused` y `restart` reinician `lastTime`; reloj, recarga y transición avanzan con `dt`.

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
2. Añadir `salto-orbital` al final de `GAMES` y `.cover-salto-orbital` en `app/globals.css` (tres anillos segmentados parcialmente encendidos en cyan, rocas magenta y sonda amarilla). Comprobar `/games`, `/juegos/salto-orbital`, `/salon` y que la Home no cambia.
3. Crear la migración, aplicarla con el MCP de Supabase (`apply_migration`), renombrar el archivo según `list_migrations` y verificar que `games` tiene 11 filas.
4. Crear `lib/games/salto-orbital/engine.ts` con anillos, tramos, sonda, salto e inversión. Verificar con `npx tsc --noEmit`.
5. Añadir asteroides, colisiones, reloj, puntuación, racha, niveles y fin.
6. Crear `components/games/salto-orbital-canvas.tsx` (800×600 lógicos, `aspect-ratio: 4 / 3`, `stop()` en la limpieza) y registrarlo en `lib/games/registry.ts`.
7. Ajustar `.crt-screen` solo si el canvas no cabe a 375, 768 y 1280 px.
8. Verificación manual (controles, nivel completo, reloj, pausa, FIN, fin por vidas, guardado, Salón, Detalle, reinicio, salir y volver), `npm run build` y `npm run lint`. Actualizar los criterios de specs previas con recuentos y borrar las filas de prueba (`delete from public.scores where player_name like 'TEST\_%'`).

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` terminan sin errores.
- [ ] `GAMES` tiene 11 entradas, `salto-orbital` es la última y `/games` muestra 11 tarjetas; el chip "ARCADE" deja 5.
- [ ] La Home muestra las mismas 6 mini-tarjetas de antes.
- [ ] `/juegos/salto-orbital` y `/juegos/salto-orbital/jugar` responden 200 y la tarjeta usa `cover-salto-orbital`.
- [ ] `public.games` tiene 11 filas e incluye `('salto-orbital', 'SALTO ORBITAL', 'ARCADE', 'cyan')`.
- [ ] El reproductor muestra un `<canvas>` de 800×600 lógicos y el puntaje no usa la simulación.
- [ ] `↑`/`↓` saltan una órbita y `Espacio` invierte el giro; la página no se desplaza.
- [ ] La inversión no se repite hasta pasados 0,6 s y el arco de recarga lo muestra.
- [ ] Recorrer un tramo apagado lo enciende; cruzarlo en pleno salto no.
- [ ] Un anillo completo queda sellado en verde, suma `500 × nivel` y no se apaga con golpes.
- [ ] Cada tramo suma `10 × nivel × racha`; la racha sube cada 12 tramos sin chocar hasta 4.
- [ ] Chocar resta una vida, apaga 3 tramos del anillo no sellado, deja la racha en 1 y da 2 s de invulnerabilidad.
- [ ] El reloj dura 45 s; al agotarse resta una vida, se reinicia y los tramos se conservan.
- [ ] Sellar los 3 anillos suma `20 × nivel × segundos restantes`, sube el nivel y apaga todo tras 1,2 s sin colisiones.
- [ ] Los asteroides aumentan con el nivel hasta 9 y parpadean 1 s sin daño al aparecer.
- [ ] La partida empieza con 3 vidas y nivel 01, y termina al perder la tercera.
- [ ] El canvas usa los colores neón y no dibuja textos ni HUD.
- [ ] PAUSA congela todo (incluido el reloj) y REANUDAR continúa sin saltos.
- [ ] El modal "FIN DEL JUEGO" se abre una sola vez al terminar; "FIN" lo abre con el puntaje actual.
- [ ] En el modal se puede escribir el nombre, con espacios, sin que el juego reaccione.
- [ ] Al guardar aparece `▸ PUNTUACIÓN GUARDADA_` y hay una fila en `scores` con `game_id = 'salto-orbital'`.
- [ ] La marca aparece en `/juegos/salto-orbital` y en `/salon` (pestaña propia y GLOBAL); el Salón muestra GLOBAL más 11 pestañas.
- [ ] "JUGAR DE NUEVO" deja puntaje 0, 3 vidas, nivel 01, todo apagado y el reloj completo.
- [ ] Al salir de la ruta no quedan `requestAnimationFrame` ni listeners; en Strict Mode no hay juego duplicado.
- [ ] A 375 px no hay scroll horizontal y se mantiene 4:3.
- [ ] `asteroids` y `torre-neon` funcionan igual y `bloque-buster` sigue simulado.
- [ ] La consola no muestra errores de hidratación en las rutas del juego, `/games` ni `/salon`.
- [ ] Los criterios de specs previas que citan 10 juegos quedan actualizados.
- [ ] No quedan filas de prueba en `scores`.

## Decisiones

- **Sí:** se implementa solo una de las 3 variantes de la game jam; las otras se descartan.
- **Sí:** juego nuevo al final de `GAMES`; no se reutiliza ningún mock.
- **Sí:** categoría `ARCADE` (pedida en el tema) y color `cyan`, el de los tramos encendidos.
- **Sí:** objetivo de recorrer las órbitas, para dar un motivo a visitar las peligrosas.
- **Sí:** inversión del giro con recarga; sin recarga se podría vibrar en el sitio para evitar todo.
- **Sí:** el reloj cuesta una vida y no la partida entera, y conserva el avance.
- **Sí:** HUD de React, canvas sin textos, sin sonido, assets ni controles táctiles.
- **Sí:** solo una migración de datos; el leaderboard de SPEC 06 ya es genérico.

## Riesgos

| Riesgo                                           | Mitigación                                                                                |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| El último tramo suelto resulta tedioso           | La inversión permite volver por él sin dar la vuelta                                      |
| Reloj demasiado holgado o justo                  | `LEVEL_TIME` es una constante; ajustar tras probar                                        |
| Dejarse golpear para reencender tramos y puntuar | Un golpe cuesta una vida (máximo 3) y rompe la racha                                      |
| Superar el tope de 9 999 999 de `submit_score`   | Inalcanzable en la práctica; el motor limita el puntaje a ese valor                       |
| Un tramo se salta con un frame largo             | `dt` máximo de 50 ms: la sonda avanza como mucho 0,125 rad, menos que un tramo (0,26 rad) |
| Strict Mode duplica bucle y listeners            | `stop()` en la limpieza del efecto                                                        |
| `Espacio` activa un botón enfocado               | `preventDefault` y foco devuelto al juego                                                 |
| Migración sobre el proyecto remoto               | Solo un `insert` aditivo                                                                  |

## Lo que **no** está en esta spec

- Controles táctiles y soporte móvil real.
- Sonido, música y assets gráficos.
- Power-ups, jefes y diseños de nivel distintos.
- Cambios de esquema en Supabase, auth real, anti-trampas y rate limit.
- Modificar juegos mock u otros juegos jugables.
- Tests automatizados.

Cada punto, si llega, va en su propia spec.
