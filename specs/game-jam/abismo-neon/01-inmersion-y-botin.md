# SPEC NN — Juego ABISMO NEÓN (variante 1: inmersión y botín) jugable en Arcade Vault

> **Status:** Propuesta game-jam (tema: "el fondo del mar", variante 1 de 3)
> **Depends on:** SPEC 01 (reproductor `GamePlayer`, `GAMES`, sesión), SPEC 02 (la Home usa `GAMES.slice(0, 6)`), SPEC 05 (patrón de motor y canvas), SPEC 06 (`games`, `scores`, `submit_score`, rankings), SPEC 07 (registro de juegos jugables)
> **Date:** 2026-12-07
> **Objective:** Crear desde cero ABISMO NEÓN, un juego de recoger perlas en una fosa marina y subirlas antes de quedarse sin oxígeno, en `/juegos/abismo-neon/jugar` como juego nuevo con id `abismo-neon`, con HUD de React y leaderboard en Supabase.

## Por qué existe esta spec

Esta variante interpreta "el fondo del mar" como **codicia contra oxígeno**: un batiscafo baja a una fosa a recoger perlas luminosas, que solo puntúan si las sube a la superficie. Cuanto más carga, más lento va y más multiplica. Se distingue de las otras dos variantes en que no hay disparos (frente a la de sonar) ni rival (frente a la de duelo): la decisión central es cuándo volver.

Aporta al vault el primer juego jugable de la categoría `ARCADE`.

Desde SPEC 06 el leaderboard es genérico: `submit_score`, `game_ranking`, `global_ranking` y `game_stats` sirven para cualquier `game_id` que exista en `public.games`. Solo hay que sembrar la fila del juego; el Salón y el Detalle ya iteran `GAMES`.

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents` (el motor solo corre en el navegador).

## Alcance

**Dentro:**

- Nuevo juego `abismo-neon` al **final** de `GAMES` (`lib/data.ts`) y su portada CSS `cover-abismo-neon` en `app/globals.css`.
- Migración `supabase/migrations/<version>_juego_abismo_neon.sql` que inserta `abismo-neon` en `public.games`.
- Motor `lib/games/abismo-neon/engine.ts` (TypeScript, sin globals): batiscafo, perlas, medusas, rapes, oxígeno, entrega en superficie, vidas, niveles y bucle con `requestAnimationFrame`.
- Componente cliente `components/games/abismo-neon-canvas.tsx` que crea el motor en `useEffect`, lo destruye al desmontar y expone pausa/reinicio.
- Registro en `lib/games/registry.ts` (`startLives: 3`, `usesLives: true`, `usesLevel: true`).
- Canvas limpio: sin HUD, textos ni overlays. El oxígeno se dibuja como un anillo alrededor del batiscafo y la carga como perlas arrastradas, sin texto.
- Paleta neón con los tokens del vault y respaldo hexadecimal.
- Teclado: flechas para moverse, `Espacio` para soltar la última perla; `preventDefault` en ambas.
- Escalado responsive (resolución lógica 800×600, CSS fluido 4:3).
- Leaderboard: el modal guarda en `scores` con `game_id = 'abismo-neon'`; aparece en `/salon` y en `/juegos/abismo-neon`.

**Fuera de alcance (specs futuras):**

- Controles táctiles / móvil.
- Sonido, música, sprites e imágenes.
- Reemplazar, renombrar o modificar juegos mock.
- Cambios de esquema en Supabase.
- Convertir en jugables otros juegos.
- Tests automatizados.
- Disparos, mejoras del batiscafo y desplazamiento de cámara (la fosa cabe en una pantalla).
- Leyenda de controles superpuesta.

## Modelo de datos

Entrada nueva en `GAMES` (interfaz `Juego`, sin cambios de tipo):

```ts
{
  id: "abismo-neon",
  title: "ABISMO NEÓN",
  short: "Baja a la fosa, llena la bodega de perlas y sube antes de ahogarte.",
  long: "Tu batiscafo desciende a una fosa donde brillan perlas: cuanto más hondo, más valen. Solo puntúan al llevarlas a la superficie, y cada perla extra multiplica el botín pero te hace más lento. Muévete con las flechas, suelta lastre con Espacio y vigila medusas, rapes y el oxígeno.",
  cat: "ARCADE",
  cover: "cover-abismo-neon",
  color: "green",
}
```

Migración (el nombre de archivo usa la versión que registre la base):

```sql
-- Spec NN: alta del juego abismo-neon en public.games.
insert into public.games (id, title, cat, color) values
  ('abismo-neon', 'ABISMO NEÓN', 'ARCADE', 'green');
```

Contrato del motor (`lib/games/abismo-neon/engine.ts`), con el contrato común de `lib/games/types.ts`:

```ts
import type { GameCallbacks, GameEngine } from "@/lib/games/types";

export function createAbismoNeonEngine(
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
): GameEngine; // start, restart, setPaused, stop
```

Controles:

| Tecla     | Acción                                                     |
| --------- | ---------------------------------------------------------- |
| Flechas   | Acelerar en esa dirección (mantenidas, admiten diagonal)   |
| `Espacio` | Soltar la última perla recogida (se pierde; una por toque) |

Entidades:

- **Batiscafo:** círculo de radio 14; empieza en (400, 60); `x` limitada a [14, 786], `y` a [60, 560].
- **Perla:** radio 8, inmóvil. Valor según la zona: alta (`y` 140–279) 10, media (280–419) 25, honda (420–550) 50.
- **Medusa:** radio 16; deriva horizontal con reaparición por el lado opuesto; `y = base + 30 · sin(2πt/3 + fase)`, `base` en [150, 520].
- **Rape:** radio 20; patrulla horizontal rebotando en los lados y persigue al batiscafo si está dentro de su radio de detección; `y` limitada a [200, 560].

Constantes del motor:

| Constante                  | Valor                                             |
| -------------------------- | ------------------------------------------------- |
| `WIDTH` × `HEIGHT`         | 800 × 600                                         |
| `SURFACE_Y`                | entrega si `y ≤ 70`                               |
| `ACCEL`                    | 600 px/s²                                         |
| Velocidad máxima           | `220 − 18 × carga` px/s                           |
| Rozamiento sin tecla (eje) | `v *= exp(−4 · dt)`                               |
| `CARGO_MAX`                | 8 perlas                                          |
| `PEARL_COUNT`              | 10 en el mapa; reposición 2 s después de recogida |
| Probabilidad de zona       | alta 0,40, media 0,35, honda 0,25                 |
| `O2_MAX`                   | 30 unidades                                       |
| Consumo de oxígeno         | `min(1,8, 1 + 0,08 × (nivel − 1))` unidades/s     |
| Medusas                    | `min(10, 3 + nivel)`                              |
| Velocidad de medusa        | `min(120, 40 + 8 × (nivel − 1))` px/s             |
| Rapes                      | 0 (niveles 1–2), 1 (3–5), 2 (6 o más)             |
| Velocidad de rape          | `min(110, 60 + 6 × (nivel − 3))` px/s             |
| Detección del rape         | `180 + 10 × carga` px                             |
| `DELIVERIES_PER_LEVEL`     | 3                                                 |
| `INVULNERABLE`             | 2 s                                               |
| `MAX_DT`                   | 0,05 s                                            |

Reglas:

- **Recoger:** al tocar una perla con menos de 8 en carga. Con la bodega llena no se recoge.
- **Entregar:** al llegar a `y ≤ 70` con carga: `puntos = suma de valores × número de perlas`. La carga se vacía.
- **Oxígeno:** se rellena al instante a 30 en la superficie (`y ≤ 70`), donde no se consume.
- **Perder una vida:** al tocar una medusa o un rape, o con oxígeno 0. Se pierde la carga y el batiscafo reaparece en (400, 60) con oxígeno 30 y 2 s de invulnerabilidad parpadeante.
- **Nivel:** empieza en 1 y sube 1 cada 3 entregas con carga.
- **Fin:** al perder la tercera vida. La carga no entregada no puntúa.

Mapeo de colores: batiscafo `--cyan`, perlas `--green` (alta), `--yellow` (media) y `--magenta` (honda), medusas `--magenta` con trazo y tentáculos, rape `--yellow` con señuelo, anillo de oxígeno `--cyan` (pasa a `--magenta` por debajo de 8). Fondo `#05050f` con degradado más oscuro hacia abajo, línea de superficie tenue y `shadowBlur` para el brillo.

Convenciones:

- Sin variables globales: el estado vive dentro de `createAbismoNeonEngine`.
- `onScore`, `onLives` y `onLevel` solo se invocan al cambiar el valor; los iniciales (0, 3, 1) se emiten en `start`/`restart`.
- Colores leídos una vez con `getComputedStyle(document.documentElement)`, con respaldo hexadecimal.
- `Math.random()` solo dentro del motor.
- Listeners de teclado en `window`, registrados en `start()` y quitados en `stop()`; `blur` suelta las teclas. Se ignoran eventos de `input`, `textarea` y `select`, y en pausa o fin.
- `preventDefault()` en `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown` y `Space` solo con el juego activo.
- `setPaused` y `restart` reinician `lastTime`.
- `onGameOver` protegido con un flag (una vez por partida).

Cambios en `GamePlayer` para `abismo-neon` (solo vía registro, sin tocar el componente):

| Elemento                         | Comportamiento                                               |
| -------------------------------- | ------------------------------------------------------------ |
| Puntuación, vidas, nivel del HUD | Vienen de `onScore`, `onLives`, `onLevel`                    |
| PAUSA / REANUDAR                 | `setPaused(paused \|\| over)` del handle                     |
| FIN                              | Congela la partida y abre el modal con el puntaje actual     |
| Fin de partida                   | `onGameOver` abre el modal automáticamente, una vez          |
| JUGAR DE NUEVO                   | `restart()` y reinicia puntaje, vidas, nivel, `saved`, error |
| GUARDAR PUNTUACIÓN               | `submitScore({ game: "abismo-neon", score, name })`          |
| Juegos no registrados            | Sin cambios (simulación actual)                              |

## Plan de implementación

Cada paso deja la app compilando y ejecutable (`npm run dev`).

1. Leer en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents`.
2. Añadir `abismo-neon` al final de `GAMES` y `.cover-abismo-neon` en `app/globals.css` (fosa en degradado, batiscafo, perlas de tres colores y una medusa en trazos neón, al estilo de `.cover-asteroids`). Comprobar que `/games`, `/juegos/abismo-neon` y `/salon` responden 200 y que la Home no cambia.
3. Crear la migración, aplicarla con el MCP de Supabase (`apply_migration`), renombrar el archivo según `list_migrations` y verificar con `execute_sql` que `games` tiene 11 filas.
4. Crear `lib/games/abismo-neon/engine.ts` según el contrato y el checklist de `.claude/skills/nuevo-juego/contrato-motor.md`. Verificar con `npx tsc --noEmit`.
5. Crear `components/games/abismo-neon-canvas.tsx` (`<canvas>` 800×600, `aspect-ratio: 4 / 3`, `stop()` en la limpieza) y registrarlo.
6. Ajustar `.crt-screen` solo si el canvas no cabe a 375, 768 y 1280 px.
7. Verificación manual (teclado, pausa, FIN, fin automático, guardado, `/salon`, detalle, reinicio, salir y volver), `npm run build` y `npm run lint`. Actualizar los criterios de specs previas con recuentos fijos y borrar las filas de prueba (`delete from public.scores where player_name like 'TEST\_%'`).

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript y `npm run lint` sin errores.
- [ ] `GAMES` tiene 11 entradas; `abismo-neon` es la última y `/games` muestra 11 tarjetas. El chip "ARCADE" deja 5 (BLOQUE BUSTER, SERPENTINA, GLOTÓN, RANARIA, ABISMO NEÓN).
- [ ] La Home sigue mostrando las mismas 6 mini-tarjetas.
- [ ] `/juegos/abismo-neon` y `/juegos/abismo-neon/jugar` responden 200; la tarjeta usa `cover-abismo-neon`.
- [ ] `public.games` tiene 11 filas e incluye `('abismo-neon', 'ABISMO NEÓN', 'ARCADE', 'green')`.
- [ ] En el reproductor hay un `<canvas>` de 800×600 lógicos y no hay incrementos automáticos de puntaje.
- [ ] Las flechas mueven el batiscafo, que no sale de los límites; ni las flechas ni `Espacio` desplazan la página.
- [ ] Cada perla en carga reduce la velocidad máxima en 18 px/s.
- [ ] Con 8 perlas no se recoge una novena.
- [ ] `Espacio` elimina la última perla de la carga, una por pulsación.
- [ ] Las perlas valen 10, 25 y 50 según la zona y una perla recogida se repone a los 2 s.
- [ ] Subir con carga suma `suma de valores × número de perlas` (p. ej. 50 + 50 + 10 = 330) y el HUD coincide; recoger sin entregar no suma.
- [ ] El anillo de oxígeno se vacía bajo la superficie y se rellena al llegar a ella.
- [ ] Tocar una medusa o un rape, o agotar el oxígeno, resta una vida, vacía la carga y reaparece en la superficie con 2 s de invulnerabilidad.
- [ ] El nivel sube en 1 cada 3 entregas, con más medusas y más rápidas.
- [ ] No hay rapes en los niveles 1–2, hay 1 en 3–5 y 2 desde el 6; ninguno sube por encima de `y = 200`.
- [ ] La partida termina al perder la tercera vida.
- [ ] El canvas usa colores neón y no dibuja HUD, puntajes ni textos.
- [ ] PAUSA congela el juego y muestra "EN PAUSA"; REANUDAR continúa sin saltos; en pausa las teclas no actúan.
- [ ] Al terminar se abre "FIN DEL JUEGO" con el puntaje final, una sola vez; "FIN" abre el modal con el puntaje actual.
- [ ] En el modal se puede escribir el nombre (incluido el espacio) sin que el juego reaccione.
- [ ] Al guardar aparece `▸ PUNTUACIÓN GUARDADA_` y existe la fila con `game_id = 'abismo-neon'`.
- [ ] `/salon` muestra GLOBAL más 11 pestañas, con la marca en ABISMO NEÓN, y `/juegos/abismo-neon` la lista en el top 10.
- [ ] "JUGAR DE NUEVO" reinicia puntaje 0, 3 vidas, nivel 01, oxígeno lleno y carga vacía.
- [ ] Al salir de la ruta no quedan `requestAnimationFrame` ni listeners; en Strict Mode no hay juego duplicado.
- [ ] A 375 px no hay scroll horizontal y se mantiene 4:3.
- [ ] Asteroids y TORRE NEÓN funcionan igual y `/juegos/bloque-buster/jugar` sigue simulado.
- [ ] La consola no muestra errores de hidratación.
- [ ] Los criterios de specs previas que citan 10 juegos, tarjetas o pestañas quedan sustituidos.
- [ ] No quedan filas de prueba en `scores`.

## Decisiones

- **Sí:** solo se implementa una de las 3 variantes de ABISMO NEÓN; las otras se descartan.
- **Sí:** juego nuevo `abismo-neon` al final de `GAMES`; los mocks no se tocan.
- **Sí:** categoría `ARCADE` (sin juegos jugables hoy) y color `green`.
- **Sí:** puntuar solo al entregar, multiplicado por el número de perlas. Crea el riesgo-recompensa que diferencia las marcas.
- **Sí:** el peso reduce la velocidad y `Espacio` suelta lastre. Da una salida de emergencia con coste.
- **Sí:** oxígeno y carga dibujados junto al batiscafo, sin texto. Evita ampliar `GameCallbacks`.
- **Sí:** una sola pantalla sin cámara. Menos código y toda la información visible.
- **No:** disparos. Convertirían el juego en un shooter.
- **No:** sonido, assets ni controles táctiles.
- **Sí:** solo una migración de datos; el leaderboard de SPEC 06 ya es genérico.

## Riesgos

| Riesgo                                                      | Mitigación                                                      |
| ----------------------------------------------------------- | --------------------------------------------------------------- |
| Strict Mode duplica bucle y listeners                       | `stop()` en la limpieza del `useEffect`.                        |
| `Espacio` activa el botón enfocado                          | `preventDefault` y foco devuelto al contenedor.                 |
| Re-renders a 60 fps                                         | Callbacks solo al cambiar el valor.                             |
| `dt` grande al volver de otra pestaña                       | `MAX_DT` y reinicio de `lastTime`.                              |
| Estrategia dominante: entregar siempre 1 o 2 perlas someras | El multiplicador crece con la carga; ajustar valores al probar. |
| Una medusa golpea sin margen de reacción                    | Zona de superficie libre (`y < 104`) e invulnerabilidad.        |
| Partidas largas con juego conservador                       | El consumo de oxígeno y los enemigos escalan por nivel.         |
| Puntaje por encima de 9999999 rechazado por `submit_score`  | Máximo por entrega 3200; harían falta más de 3000 entregas.     |
| Migración sobre el proyecto remoto                          | `insert` aditivo.                                               |

## Lo que **no** está en esta spec

- Controles táctiles y soporte móvil.
- Sonido, música y assets gráficos.
- Cambios de esquema en Supabase, auth real, anti-trampas y rate limit.
- Modificar o eliminar juegos mock.
- Otros juegos jugables.
- Tests automatizados.

Cada punto, si llega, va en su propia spec.
