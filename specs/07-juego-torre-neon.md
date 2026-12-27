# SPEC 07 — Juego TORRE NEÓN jugable en Arcade Vault

> **Status:** implementado
> **Depends on:** SPEC 01 (reproductor `GamePlayer`, `GAMES`, sesión), SPEC 02 (la Home usa `GAMES.slice(0, 6)`), SPEC 05 (patrón de motor y canvas), SPEC 06 (`games`, `scores`, `submit_score`, rankings)
> **Date:** 2026-12-03
> **Objective:** Portar `references/started-games/03-tetris` a TypeScript como motor en `lib/` y mostrarlo en `/juegos/torre-neon/jugar` como juego nuevo con id `torre-neon` (título original TORRE NEÓN), con HUD de React y leaderboard en Supabase, introduciendo un registro de juegos jugables y sin alterar los demás juegos.

## Por qué existe esta spec

El juego de referencia (`game.js`, ~330 líneas, tablero 10×20 con celdas de 30 px en un canvas de 300×600 y un segundo canvas de 120×120 para la siguiente pieza) usa variables globales, `document.getElementById` para dos canvas y cinco elementos del DOM (`score`, `lines`, `level`, overlay y botón de reinicio), un `keydown` en `document`, un conmutador de tema con `localStorage` y un overlay propio de "PAUSA"/"GAME OVER". No puede incrustarse en React: filtraría listeners al desmontar y no podría comunicarse con el HUD. Se encapsula como motor con ciclo de vida, igual que Asteroids en SPEC 05.

El nombre del original es la marca de un juego comercial; el vault usa un nombre y una estética originales (**TORRE NEÓN**) y porta solo las mecánicas del género (piezas que caen, rotación, limpieza de líneas).

Además, `GamePlayer` hoy solo distingue Asteroids con una rama `isAsteroids`. Con un segundo juego jugable se introduce un registro (`lib/games/registry.ts`) para no añadir una rama por juego.

Desde SPEC 06 el leaderboard ya es genérico: `submit_score`, `game_ranking`, `global_ranking` y `game_stats` sirven para cualquier `game_id` que exista en `public.games`. Por eso esta spec solo necesita sembrar la fila del juego; el Salón (`app/salon/page.tsx`, `components/hall-of-fame.tsx`) y el Detalle ya iteran `GAMES`.

El README del original habla de 7 piezas, pero `game.js` define una **8.ª pieza "N" (tuerca)**: un anillo de 3×3 con el centro hueco, que sale con la misma probabilidad que las demás (`Math.floor(Math.random() * 8) + 1`). Tampoco documenta que el soft drop fija la pieza en el acto si no puede bajar, que no hay *lock delay* ni que `dropAccum` se reinicia a 0 (no resta el intervalo). Todo se porta tal cual. El conmutador de tema claro/oscuro y la tecla `P` **no** se portan (ver Decisiones).

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents` (el motor solo corre en el navegador).

## Alcance

**Dentro:**

- Nuevo juego `torre-neon` en `GAMES` (`lib/data.ts`), añadido **al final** del arreglo, y su portada CSS `cover-torre-neon` en `app/globals.css`.
- Migración `supabase/migrations/<version>_juego_torre_neon.sql` que inserta `torre-neon` en `public.games`.
- Motor `lib/games/torre-neon/engine.ts` (TypeScript, sin globals): tablero, 8 piezas (incluida la tuerca), colisiones, rotación con *wall kicks*, soft/hard drop, pieza fantasma, limpieza de líneas, puntuación, niveles y velocidad, vista previa de la siguiente pieza, bucle con `requestAnimationFrame`, portados de `game.js`.
- Componente cliente `components/games/torre-neon-canvas.tsx` que crea el motor en `useEffect`, lo destruye al desmontar y expone pausa/reinicio.
- Refactor a registro de juegos jugables: `lib/games/types.ts` (contrato común), `lib/games/registry.ts`, y `GamePlayer` usa el registro en lugar de la rama `isAsteroids`. Asteroids se migra al registro sin cambios de comportamiento.
- Registro de `torre-neon` en `lib/games/registry.ts` (`startLives: 0`, `usesLives: false`, `usesLevel: true`).
- Canvas limpio: sin HUD, textos de puntaje, etiquetas ("NEXT"), ni overlays de fin o pausa (los muestra React). La vista previa de la siguiente pieza se dibuja como forma en un recuadro, sin texto.
- Paleta neón con los tokens del vault (`--cyan`, `--magenta`, `--yellow`, `--green`) y respaldo hexadecimal.
- Teclado: `←`/`→` mover, `↑` o `X` rotar en sentido horario, `↓` soft drop, `Espacio` hard drop; `preventDefault` en flechas y `Espacio` para que no desplacen la página.
- Escalado responsive (resolución lógica fija 800×600, tamaño CSS fluido con proporción 4:3; tablero de 10×20 con celdas de 28 px, 280×560, centrado).
- Leyenda de controles (solo `torre-neon`): capa HTML de React superpuesta dentro de `.crt-screen`, en la zona libre a la izquierda del pozo, con las teclas disponibles. El canvas sigue sin textos. Oculta por debajo de 640 px de ancho de ventana.
- Leaderboard: guardar desde el modal escribe en `scores` con `game_id = 'torre-neon'`; aparece en `/salon` (pestaña propia y GLOBAL) y en `/juegos/torre-neon`.

**Fuera de alcance (specs futuras):**

- Controles táctiles / móvil (en pantallas táctiles se muestra pero no se controla).
- Sonido, música, sprites e imágenes del original (se dibuja todo en canvas).
- Reemplazar, renombrar o modificar juegos mock (en particular `CAÍDA`, del mismo género).
- Cambios de esquema en Supabase (tablas, vistas, `submit_score`).
- Convertir en jugables otros juegos.
- Tests automatizados.
- Conmutador de tema claro/oscuro del original.
- Tecla `P` de pausa (la pausa es el botón PAUSA del HUD).
- Contador de líneas en el HUD.
- Leyenda de controles en Asteroids u otros juegos.
- Mejoras de jugabilidad no presentes en el original (bolsa de 7, *lock delay*, *hold*, rotación antihoraria, autorrepetición propia de `↓`).

## Modelo de datos

Entrada nueva en `GAMES` (misma interfaz `Juego`, sin cambios de tipo):

```ts
{
  id: "torre-neon",
  title: "TORRE NEÓN",
  short: "Apila piezas de neón y limpia líneas antes de tocar el techo.",
  long: "Ocho piezas de luz caen sobre una torre de 10 columnas; entre ellas, una tuerca hueca que no encaja en ningún manual. Rótalas, déjalas caer de golpe y completa líneas para subir de nivel. Cada 10 líneas la caída se acelera.",
  cat: "PUZZLE",
  cover: "cover-torre-neon",
  color: "cyan",
}
```

Migración (el nombre de archivo usa la versión que registre la base):

```sql
-- Spec 07: alta del juego torre-neon en public.games.
insert into public.games (id, title, cat, color) values
  ('torre-neon', 'TORRE NEÓN', 'PUZZLE', 'cyan');
```

Contrato del motor (`lib/games/torre-neon/engine.ts`), según `.claude/skills/nuevo-juego/contrato-motor.md`:

```ts
import type { GameCallbacks, GameEngine } from "@/lib/games/types";

export function createTorreNeonEngine(
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
): GameEngine; // start, restart, setPaused, stop
```

Contrato común (`lib/games/types.ts`) y registro (`lib/games/registry.ts`):

```ts
export interface GameCallbacks {
  onScore(score: number): void;
  onLives(lives: number): void;
  onLevel(level: number): void;
  onGameOver(finalScore: number): void; // una sola vez por partida
}
export interface GameEngine {
  start(): void;
  restart(): void;
  setPaused(paused: boolean): void;
  stop(): void;
}
export interface GameHandle {
  restart(): void;
  setPaused(paused: boolean): void;
}
export interface PlayableGame {
  Component: React.ComponentType<
    GameCallbacks & { ref?: React.Ref<GameHandle> }
  >;
  startLives: number; // valor inicial del HUD al reiniciar
  usesLives: boolean; // false → el HUD muestra "—"
  usesLevel: boolean;
}
export const GAME_REGISTRY: Record<string, PlayableGame>;
```

`torre-neon` nunca llama `onLives`; `onLevel` se emite con 1 al iniciar/reiniciar y al cambiar de nivel.

Constantes portadas sin cambios de jugabilidad: `COLS = 10`, `ROWS = 20`; `PIECES` (I, O, T, S, Z, J, L y N "tuerca" 3×3 hueca) con las mismas matrices y elección uniforme entre las 8; aparición en `x = floor(COLS/2) − floor(ancho/2)`, `y = 0`; rotación horaria transpuesta + reverso (`rotateCW`) con *kicks* `[0, −1, 1, −2, 2]`; `LINE_SCORES = [0, 100, 300, 500, 800]` × nivel; hard drop +2 por celda recorrida y soft drop +1 por fila; `level = floor(lines / 10) + 1`; `dropInterval = max(100, 1000 − (level − 1) × 90)` ms (inicial 1000); `dropAccum` se pone a 0 tras cada caída automática; pieza fantasma con `globalAlpha = 0.2`; sin *lock delay*. Se cambian solo la presentación (`BLOCK = 28`, canvas 800×600, colores neón) y se añade `dt` máximo de 50 ms.

Mapeo de colores (tokens del vault, las piezas se distinguen también por su forma): I y J `--cyan`, O y L `--yellow`, T y Z `--magenta`, S `--green`, N (tuerca) `--ink` (respaldo hexadecimal tomado de `app/globals.css`). Fondo `#05050f`, rejilla tenue, `shadowBlur` para el brillo, borde del pozo y recuadro de vista previa con trazo neón.

Distribución del canvas 800×600: pozo de 280×560 centrado horizontalmente con 20 px de margen vertical; recuadro de vista previa (4×4 celdas de 28 px) a la derecha del pozo, alineado arriba, sin texto.

Convenciones (comunes a todos los motores):

- Sin variables globales: el estado vive dentro de `createTorreNeonEngine`.
- Los callbacks solo se invocan cuando el valor cambia (no en cada frame).
- Los colores se leen una vez con `getComputedStyle(document.documentElement)` con respaldo hexadecimal.
- `Math.random()` solo dentro del motor (corre tras `useEffect`): sin riesgo de hidratación.
- Listeners de teclado en `window`, registrados en `start()` y quitados en `stop()`. Se ignoran eventos cuyo `target` sea `input`, `textarea` o `select`, y mientras el juego está en pausa o terminado.
- `preventDefault()` en `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown` y `Space` solo con el juego activo.
- `setPaused` y `restart` reinician `lastTime` para evitar saltos de `dt`.
- Las acciones por tecla son discretas (un `keydown` = una acción), como el original; la autorrepetición la da el sistema operativo.

Cambios en `GamePlayer` para `torre-neon`:

| Elemento                         | Comportamiento                                                        |
| -------------------------------- | --------------------------------------------------------------------- |
| Puntuación, vidas, nivel del HUD | Vienen de `onScore` y `onLevel`; Vidas muestra `—` (`usesLives: false`) |
| PAUSA / REANUDAR                 | `setPaused(paused \|\| over)` del handle                              |
| FIN                              | Congela la partida y abre el modal con el puntaje actual              |
| Fin de partida                   | `onGameOver` abre el modal automáticamente, una vez                   |
| JUGAR DE NUEVO                   | `restart()` y reinicia puntaje, vidas, nivel, `saved`, error          |
| GUARDAR PUNTUACIÓN               | Igual que hoy: `submitScore({ game: "torre-neon", score, name })`     |
| Juegos no registrados            | Sin cambios (simulación actual)                                       |

## Plan de implementación

Cada paso deja la app compilando y ejecutable (`npm run dev`).

1. Leer en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents`. Leer completo `references/started-games/03-tetris/game.js`.
2. Añadir `torre-neon` al final de `GAMES` y `.cover-torre-neon` en `app/globals.css` (SVG de trazos neón al estilo de `.cover-asteroids`: pila irregular de celdas con contorno de colores, una pieza cayendo con su fantasma punteado debajo y la tuerca en primer plano; distinta de `.cover-tetro`). Comprobar que `/games`, `/juegos/torre-neon` y `/salon` responden 200 y que la Home muestra los mismos 6 juegos.
3. Crear la migración que inserta `torre-neon` en `public.games`, aplicarla con el MCP de Supabase (`apply_migration`) y renombrar el archivo según la versión de `list_migrations`. Verificar con `execute_sql` que `games` tiene 10 filas.
4. Refactor a registro: crear `lib/games/types.ts` y `lib/games/registry.ts`, adaptar `AsteroidsCanvas` al contrato común y reemplazar la rama `isAsteroids` de `components/game-player.tsx` por `GAME_REGISTRY[game.id]`. Verificar que Asteroids se comporta igual (pausa, FIN, fin por vidas, guardado, reinicio) y que `bloque-buster` sigue simulado.
5. Crear `lib/games/torre-neon/engine.ts` según el contrato y el checklist de `contrato-motor.md`. Verificar con `npx tsc --noEmit`.
6. Crear `components/games/torre-neon-canvas.tsx` (`<canvas>` de 800×600 lógicos, CSS fluido con `aspect-ratio: 4 / 3`, motor en `useEffect` con `stop()` en la limpieza) y registrarlo en `lib/games/registry.ts`.
7. Ajustar `.crt-screen` solo si el canvas 4:3 no cabe a 375, 768 y 1280 px (cambios mínimos, sin afectar a otros juegos).
8. Verificación manual en el navegador (teclado, pausa, FIN, fin automático, guardado en Supabase, aparición en `/salon` y `/juegos/torre-neon`, reinicio, salir y volver), `npm run build` y `npm run lint`. Actualizar los criterios de specs previas que fijan recuentos de juegos. Borrar las filas de prueba (`delete from public.scores where player_name like 'TEST\_%'`).
9. Añadir la leyenda de controles en `components/games/torre-neon-canvas.tsx` (envoltorio relativo con el `<canvas>` y una capa absoluta sobre la zona izquierda del canvas, sin cubrir el pozo; tamaño de texto proporcional al ancho del juego) y sus estilos en `app/globals.css` (oculta con `max-width: 639px`). Verificar a 375, 768 y 1280 px y que Asteroids no cambia.

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript y `npm run lint` sin errores.
- [ ] `GAMES` tiene 10 entradas; `torre-neon` es la última y `/games` muestra 10 tarjetas. El chip "PUZZLE" deja 2 (CAÍDA, TORRE NEÓN). _(Actualizado: con SALTO ORBITAL y FURIA VIAL el catálogo tiene 13 juegos; ARCADE deja 6, VERSUS deja 2 y el Salón, GLOBAL + 13 pestañas.)_
- [ ] La Home sigue mostrando exactamente las mismas 6 mini-tarjetas (`GAMES.slice(0, 6)`).
- [ ] `/juegos/torre-neon` y `/juegos/torre-neon/jugar` responden 200; la tarjeta usa la portada `cover-torre-neon`.
- [ ] `public.games` tiene 10 filas e incluye `('torre-neon', 'TORRE NEÓN', 'PUZZLE', 'cyan')`. _(Actualizado: con SALTO ORBITAL y FURIA VIAL el catálogo tiene 13 juegos; ARCADE deja 6, VERSUS deja 2 y el Salón, GLOBAL + 13 pestañas.)_
- [ ] En `/juegos/torre-neon/jugar` aparece un `<canvas>` de 800×600 lógicos en lugar de la arena decorativa y no hay incrementos automáticos de puntaje.
- [ ] `←`/`→` mueven la pieza una columna, `↑` y `X` la rotan en sentido horario, `↓` la baja una fila y `Espacio` la deja caer de golpe; ninguna de esas teclas desplaza la página. `P` no tiene efecto.
- [ ] Las piezas no atraviesan paredes, suelo ni bloques fijos; una rotación pegada a la pared se desplaza hasta 2 columnas si cabe y, si no cabe, no rota.
- [ ] Aparecen las 8 piezas, incluida la tuerca (anillo 3×3 hueco); la vista previa muestra siempre la pieza que aparece a continuación.
- [ ] La pieza fantasma se dibuja translúcida en la fila donde aterrizaría la pieza actual.
- [ ] Limpiar 1, 2, 3 o 4 líneas a la vez suma 100, 300, 500 u 800 × nivel; el hard drop suma 2 por fila recorrida y cada `↓` que baja la pieza suma 1. El puntaje del HUD coincide.
- [ ] El nivel del HUD empieza en 01 y sube en 1 cada 10 líneas; la caída automática se acelera al subir de nivel. Vidas muestra `—` durante toda la partida.
- [ ] La partida termina cuando la pieza nueva colisiona al aparecer.
- [ ] El canvas usa los colores neón del vault y no dibuja HUD, puntajes ni textos de fin o pausa.
- [ ] PAUSA congela el juego y muestra "EN PAUSA"; REANUDAR continúa sin saltos. Con pausa, las teclas no actúan.
- [ ] Al terminar la partida se abre el modal "FIN DEL JUEGO" con el puntaje final, una sola vez.
- [ ] "FIN" abre el modal con el puntaje actual y detiene el juego.
- [ ] En el modal se puede escribir el nombre (incluido el espacio) sin que el juego reaccione ni la página se desplace.
- [ ] Al guardar aparece `▸ PUNTUACIÓN GUARDADA_` y existe la fila en `scores` con `game_id = 'torre-neon'`.
- [ ] Tras guardar, `/salon` muestra la pestaña de TORRE NEÓN con la marca (y cuenta en GLOBAL) y `/juegos/torre-neon` la muestra en el top 10, con "Partidas" y "Mejor global" reales.
- [ ] `/salon` muestra GLOBAL más 10 pestañas de juegos. _(Actualizado: con SALTO ORBITAL y FURIA VIAL el catálogo tiene 13 juegos; ARCADE deja 6, VERSUS deja 2 y el Salón, GLOBAL + 13 pestañas.)_
- [ ] "JUGAR DE NUEVO" reinicia puntaje en 0, nivel 01, Vidas `—` y tablero vacío con pieza y vista previa nuevas.
- [ ] Al pulsar "SALIR" o navegar a otra ruta no queda ningún `requestAnimationFrame` ni listener activo; volver a entrar inicia una partida limpia.
- [ ] En desarrollo (Strict Mode) no se ve el juego duplicado ni la velocidad doble.
- [ ] A 375 px el canvas no provoca scroll horizontal y mantiene la proporción 4:3.
- [ ] `/juegos/asteroids/jugar` sigue funcionando igual y `/juegos/bloque-buster/jugar` sigue simulado.
- [ ] La consola no muestra errores de hidratación en `/games`, `/juegos/torre-neon`, `/juegos/torre-neon/jugar` ni `/salon`.
- [ ] Los criterios de specs previas que citan 9 tarjetas/juegos/pestañas quedan sustituidos por los nuevos recuentos.
- [ ] Con ventana de 640 px o más, `/juegos/torre-neon/jugar` muestra dentro del marco del juego, a la izquierda del pozo, la leyenda de teclas (`←`/`→` mover, `↑`/`X` rotar, `↓` bajar, `Espacio` soltar) como HTML, sin tapar el pozo ni la vista previa; por debajo de 640 px no se muestra. Asteroids no muestra leyenda.
- [ ] No quedan filas de prueba (`player_name like 'TEST\_%'`) en `scores`.

## Decisiones

- **Sí:** juego nuevo con id `torre-neon` al final de `GAMES`. No altera la Home ni el orden de las tarjetas; los mocks no se tocan.
- **No:** reutilizar el mock `CAÍDA`. Conservaría el recuento, pero mezclaría puntajes simulados con reales.
- **Sí:** nombre original `TORRE NEÓN`. El nombre del original es una marca comercial; se portan solo las mecánicas del género.
- **Sí:** motor TypeScript en `lib/games/torre-neon/` + componente React, con el patrón de SPEC 05 (ciclo de vida con `stop()`, callbacks al HUD, tipado).
- **No:** copiar el original a `public/` en un iframe. No se integra con puntaje, pausa ni el modal de guardado.
- **Sí:** registro de juegos jugables (`lib/games/registry.ts`). Evita una rama `if` por juego en `GamePlayer`.
- **Sí:** HUD de React y canvas limpio; paleta neón del vault.
- **No:** sonido, música, sprites ni imágenes del original. Amplían el alcance y requieren gestión de assets.
- **No:** controles táctiles; van en una spec aparte.
- **Sí:** solo una migración de datos (`insert` en `games`); el leaderboard de SPEC 06 ya es genérico.
- **Sí:** categoría `PUZZLE` y color `cyan`. Es el género natural y no repite el `magenta` de `CAÍDA`.
- **No:** tecla `P`. La pausa es el botón del HUD, como en Asteroids; evita ampliar `GameCallbacks`.
- **Sí:** vidas no aplican (`usesLives: false`, HUD `—`); nivel = `floor(líneas/10) + 1` (`usesLevel: true`).
- **No:** contador de líneas en el HUD. Las líneas siguen contando dentro del motor; mostrarlas exigiría un callback y un stat nuevos.
- **Sí:** canvas 800×600 (4:3) con el pozo centrado y celdas de 28 px. Encaja en `.crt-screen` sin cambiar su proporción; la resolución 300×600 del original obligaría a un CRT distinto para este juego.
- **Sí:** vista previa de la siguiente pieza dibujada en el canvas como forma, sin texto. Es información de juego, no HUD textual; evita un callback `onNext`.
- **Sí:** jugabilidad tal cual (8 piezas con elección uniforme, *kicks*, sin *lock delay*, fórmulas de puntuación y velocidad) + tope de `dt` de 50 ms, que solo afecta a frames largos.
- **Sí:** la tuerca se porta aunque el README no la documente, porque existe en `game.js`.
- **Sí:** 8 piezas con 5 colores (pares I/J, O/L, T/Z comparten token). La paleta del vault tiene 4 neones; las piezas se distinguen por forma.
- **Sí:** leyenda de controles como capa React dentro del CRT, no dibujada en el canvas. Mantiene el canvas sin textos, es accesible y escala con CSS. Solo `torre-neon`, y oculta en móvil porque no hay teclado.
- **No:** conmutador de tema claro/oscuro. El vault es oscuro y no persiste preferencias por juego.

## Riesgos

| Riesgo                                                                     | Mitigación                                                                             |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Strict Mode monta el efecto dos veces y duplica bucle y listeners          | `stop()` en la limpieza del `useEffect`; criterio específico.                          |
| `Espacio` activa el botón enfocado o el juego reacciona al escribir        | `preventDefault` con el juego activo; ignorar `input`; devolver el foco al contenedor. |
| Re-renders de `GamePlayer` a 60 fps                                        | Callbacks solo al cambiar el valor.                                                    |
| `dt` grande al volver de otra pestaña o al reanudar                        | Tope de 50 ms y reinicio de `lastTime` en `setPaused`/`restart`.                       |
| Migración aplicada al proyecto remoto                                      | Es solo un `insert` aditivo; se renombra el archivo según `list_migrations`.           |
| Sin la fila en `games`, `submit_score` rechaza el guardado                 | Paso 3 antes de integrar el canvas; criterio de filas en `games`.                      |
| Añadir un juego rompe criterios con recuentos fijos de specs previas       | Criterio explícito de sustitución.                                                     |
| El refactor a registro cambia el comportamiento de Asteroids               | Paso dedicado con verificación de Asteroids antes de añadir el juego nuevo.            |
| A 375 px el pozo vertical en un canvas 4:3 deja celdas de ~10 px           | Criterio a 375 px; el móvil no es jugable (sin táctil) y queda fuera de alcance.        |
| Autorrepetición de `↓`/`←`/`→` depende del sistema operativo               | Comportamiento igual al original, declarado en convenciones; sin DAS propio.           |
| Pares de piezas con el mismo color confunden                               | Decisión explícita; formas distintas y vista previa visible.                           |
| La tuerca puede bloquear el pozo rápido (no encaja en huecos estrechos)    | Es jugabilidad del original y se porta sin cambios.                                     |
| Fin de partida y `onGameOver` llamados dos veces (en `spawn` y en el bucle) | Flag `gameOverSent`; el bucle no programa más frames tras el fin.                     |
| `onGameOver` dentro del manejador de `keydown` (hard drop) se dispara en un evento | Mismo flag; el callback solo cambia estado de React.                            |

## Lo que **no** está en esta spec

- Controles táctiles y soporte móvil real.
- Sonido, música y assets gráficos.
- Cambios de esquema en Supabase, auth real, anti-trampas y rate limit.
- Modificar o eliminar juegos mock.
- Otros juegos jugables.
- Tests automatizados.
- Tema claro, tecla `P`, contador de líneas y mejoras de jugabilidad modernas.

Cada punto, si llega, va en su propia spec.
