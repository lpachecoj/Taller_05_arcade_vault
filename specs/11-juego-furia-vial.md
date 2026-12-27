# SPEC 11 — Juego FURIA VIAL jugable en Arcade Vault

> **Status:** aprobado **Depends on:** SPEC 01 (reproductor `GamePlayer`, `GAMES`, sesión), SPEC 02 (la Home usa `GAMES.slice(0, 6)`), SPEC 05 (patrón de motor y canvas), SPEC 06 (`games`, `scores`, `submit_score`, rankings), SPEC 08–10 (contrato `SkinId`, `getPalette(skin)`, `setSkin` y selector)
> **Date:** 2026-12-27
> **Objective:** Crear desde cero el juego FURIA VIAL (carrera de motos con bate) como motor TypeScript en `lib/games/furia-vial/` y mostrarlo en `/juegos/furia-vial/jugar` como juego nuevo con id `furia-vial`, con HUD de React, skins neón, retro y clásico, y leaderboard en Supabase, mientras los demás juegos siguen como están.

## Por qué existe esta spec

Idea: pilotas una moto por una autopista infinita de 4 carriles, vista cenital con scroll vertical. Los rivales intentan adelantarte, cerrarte el paso o bloquearte. Tú los adelantas para sumar puntos o sacas un bate y los derribas. Aporta al vault un juego de velocidad y reflejos, y la segunda entrada de la categoría `VERSUS`, que hoy solo tiene `duelo-pixel`.

Desde SPEC 06 el leaderboard ya es genérico: `submit_score`, `game_ranking`, `global_ranking` y `game_stats` sirven para cualquier `game_id` que exista en `public.games`. Esta spec solo siembra la fila del juego. El Salón y el Detalle ya iteran `GAMES`. `lib/games/registry.ts` ya existe, así que solo se añade una entrada.

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents` (el motor solo corre en el navegador).

## Alcance

**Dentro:**

- Nuevo juego `furia-vial` en `GAMES` (`lib/data.ts`), **al final** del arreglo, y su portada `.cover-furia-vial` en `app/globals.css`.
- Migración `supabase/migrations/<version>_juego_furia_vial.sql` que inserta `furia-vial` en `public.games`.
- Motor `lib/games/furia-vial/engine.ts` (sin globals): entidades `Bike`, `Rival` (3 subtipos), `Hazard` (cono y aceite), `Bat`, `Particle` y `Road`, con bucle `requestAnimationFrame`, colisiones AABB, combo, niveles y vidas.
- Componente cliente `components/games/furia-vial-canvas.tsx` que crea el motor en `useEffect`, lo destruye al desmontar y expone pausa y reinicio. Acepta la prop `skin`.
- Registro en `lib/games/registry.ts`: `startLives: 3`, `usesLives: true`, `usesLevel: true`, `skins: true`.
- **Skins** neón, retro y clásico con paleta completa, `getPalette(skin)` y `setSkin` en caliente (selector genérico existente, clave `av_skin_furia-vial`).
- Canvas limpio: sin HUD, textos de puntaje ni overlays de fin o pausa (los muestra React).
- Teclado: `←` `→` mover, `↑` acelerar, `↓` frenar, `Espacio` golpe de bate. `preventDefault` en esas teclas solo con el juego activo.
- Canvas de 480×640 lógicos (proporción 3:4), centrado a alto completo dentro del marco 4:3 del reproductor (como Frogger).
- Leaderboard: guardar desde el modal escribe en `scores` con `game_id = 'furia-vial'`; aparece en `/salon` (pestaña propia y GLOBAL) y en `/juegos/furia-vial`.

**Fuera de alcance (specs futuras):**

- Controles táctiles / móvil.
- Sonido, música, sprites e imágenes (todo se dibuja en canvas).
- Rivales que usan bate contra el jugador, colisiones entre rivales y efectos en cadena.
- Power-ups, modos de dos jugadores y circuitos con curvas o vista en perspectiva.
- Reemplazar o modificar juegos mock (`duelo-pixel`, `ranaria`…).
- Cambios de esquema en Supabase.
- Tests automatizados.

## Modelo de datos

Entrada nueva en `GAMES` (misma interfaz `Juego`):

```ts
{
  id: "furia-vial",
  title: "FURIA VIAL",
  short: "Adelanta, esquiva y reparte batazos desde tu moto.",
  long: "Acelera por una autopista de neón con rivales pegados a tu rueda trasera. Cada adelantamiento suma puntos, y cuando alguno se te empareja puedes sacar el bate y mandarlo contra el guardarraíl. Aguanta con tres vidas y no te quedes sin pista.",
  cat: "VERSUS",
  cover: "cover-furia-vial",
  color: "yellow",
}
```

Migración (el nombre de archivo usa la versión que registre la base):

```sql
-- Spec 11: alta del juego furia-vial en public.games.
insert into public.games (id, title, cat, color) values
  ('furia-vial', 'FURIA VIAL', 'VERSUS', 'yellow');
```

Contrato del motor (`lib/games/furia-vial/engine.ts`), según `contrato-motor.md` y las skins de SPEC 08–10:

```ts
import type { GameCallbacks, GameEngine, SkinId } from "@/lib/games/types";

export function createFuriaVialEngine(
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
  options?: { skin?: SkinId }, // ausente = "neon"
): GameEngine; // start, restart, setPaused, stop, setSkin
```

### Pista y jugador

- Canvas 480×640. Carretera de 4 carriles: `ROAD_X = 80`, `ROAD_W = 320`, `LANE_W = 80`. Las bandas laterales (0–80 y 400–480) son escenario.
- La moto (`Bike`, 24×44 px) está fija en `y = 520` y se mueve lateralmente de forma continua (no por carriles) a `300 px/s`, limitada a los bordes de la carretera.
- Velocidad de scroll: `V0 = 240 px/s`. `↑` acelera hasta ×1,3 y `↓` frena hasta ×0,6 (suavizado, `±0,8 × V0 /s²`).
- Tocar un borde de la carretera multiplica la velocidad por ×0,7 mientras dure el contacto. No quita vida.
- Metros recorridos = `px de scroll / 10`.

### Rivales (IA)

| Subtipo      | Velocidad (× base de nivel)         | Comportamiento                                                                  | Forma (distinguible sin color)      |
| ------------ | ----------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------- |
| `corredor`   | 0,9–1,1                             | Mantiene carril; cada 3–6 s cambia a un carril contiguo libre                   | Moto simple                         |
| `acosador`   | 1,15 (entra por abajo y te alcanza) | Al emparejarse contigo (dentro de ±40 px en `y`) se desplaza hacia tu carril    | Moto estrecha con carenado en punta |
| `bloqueador` | 0,7 (entra por arriba)              | Se coloca en tu carril, delante, y frena tu avance si no lo esquivas o derribas | Moto ancha con maletas laterales    |

- Los rivales **no colisionan entre sí**: al generarlos se exige un hueco mínimo de 120 px en `y` en su carril, y los cambios de carril solo ocurren si el carril destino está libre en ±60 px.
- Un rival que te adelanta (te supera hacia arriba) vuelve a quedar por delante y puede ser adelantado de nuevo, pero **cada rival puntúa adelantamiento una sola vez** (`passed`).
- Nacen fuera de pantalla (`y < -60` o `y > 700`), nunca encima de la moto.

### Bate

- Alcance: rectángulo lateral desde el borde de la moto hasta 72 px hacia el lado, con ±36 px de alto respecto al centro de la moto.
- Duración del golpe: 0,25 s. Recarga: 1,2 s contadas desde el inicio del golpe.
- Lado: golpea hacia el lado donde haya un rival dentro del alcance. Si hay rivales en ambos lados, el más cercano. Si no hay ninguno, golpe en falso hacia el último lado de movimiento (derecha por defecto) y consume la recarga.
- Un rival golpeado es **derribado**: sale despedido lateralmente hacia el borde (400 px/s, girando), no hace daño, desaparece a los 2 s y cuenta como derribo.

### Obstáculos (`Hazard`, desde el nivel 2)

- **Cono:** colisión = −1 vida.
- **Aceite:** mientras la moto lo toca y 0,7 s después, el control lateral queda al ×0,3. No quita vida.
- Se mueven con la pista (a la velocidad de scroll). Mismo hueco mínimo al generarlos que los rivales.

### Vidas, invulnerabilidad y fin

- Empieza con **3 vidas**. Colisionar con un rival no derribado o con un cono quita 1 vida y activa **2 s de invulnerabilidad** (la moto parpadea; no colisiona con rivales ni conos, sí con aceite).
- Con 0 vidas: `onGameOver(finalScore)` una sola vez. No hay victoria.

### Puntaje y niveles

| Evento                             | Puntos                              |
| ---------------------------------- | ----------------------------------- |
| Adelantamiento (una vez por rival) | +25                                 |
| Derribo                            | +100 × combo                        |
| Distancia                          | +1 por cada 10 m (100 px de scroll) |

- **Combo:** el 1.er derribo vale ×1. Otro derribo en menos de 3 s lo sube a ×2 y el siguiente a ×3 (tope). Si pasan 3 s sin derribo, vuelve a ×1.
- Un rival derribado no cuenta además como adelantamiento.
- **Nivel:** sube cada 10 eventos acumulados (adelantamientos + derribos). Velocidad base `V0 × (1 + 0,08 × (min(nivel, 12) − 1))`; máximo de rivales simultáneos `round(3 + (min(nivel, 12) − 1) × 5 / 11)` (3 → 8); los obstáculos aparecen desde el nivel 2.
- Constantes: `MAX_DT = 0.05` (50 ms), tope de nivel 12.

### Paletas

El neón conserva tokens con respaldo hex y las otras dos son literales. `glow` es el factor del `shadowBlur`.

| Clave Palette | neon                                | retro                       | clasico                     |
| ------------- | ----------------------------------- | --------------------------- | --------------------------- |
| `bg`          | `#05050f`                           | `#0a0f0a`                   | `#060606`                   |
| `road`        | `#0b0b1c`                           | `#121a12`                   | `#161616`                   |
| `line`        | `rgba(245, 255, 0, 0.45)`           | `rgba(242, 242, 242, 0.35)` | `rgba(255, 255, 255, 0.30)` |
| `edge`        | `rgba(230, 233, 255, 0.35)`         | `rgba(51, 255, 51, 0.35)`   | `rgba(255, 255, 255, 0.40)` |
| `bike`        | token `--cyan` (resp. `#00f5ff`)    | `#33ff33`                   | `#ffffff`                   |
| `bat`         | `#e6e9ff`                           | `#f2f2f2`                   | `#bdbdbd`                   |
| `corredor`    | token `--magenta` (resp. `#ff006e`) | `#ff4d4d`                   | `#9e9e9e`                   |
| `acosador`    | token `--yellow` (resp. `#f5ff00`)  | `#ffb000`                   | `#dcdcdc`                   |
| `bloqueador`  | token `--green` (resp. `#00ff88`)   | `#4dc3ff`                   | `#7a7a7a`                   |
| `cone`        | token `--magenta` (resp. `#ff006e`) | `#ffb000`                   | `#f2f2f2`                   |
| `oil`         | `#9d7bff`                           | `#4dc3ff`                   | `#8c8c8c`                   |
| `spark`       | token `--yellow` (resp. `#f5ff00`)  | `#ffb000`                   | `#e0e0e0`                   |
| `glow`        | `1`                                 | `0`                         | `0`                         |

Distinción por forma y tamaño en las tres skins: moto del jugador (con bate visible durante el golpe), `corredor` (moto simple), `acosador` (estrecha con punta), `bloqueador` (ancha con maletas), cono (triángulo) y aceite (elipse plana). El color es una ayuda adicional.

### Convenciones (comunes a todos los motores)

- Sin variables globales: el estado vive dentro de `createFuriaVialEngine`.
- Los callbacks solo se invocan cuando el valor cambia; se emiten los valores iniciales en `start` y `restart`.
- Los colores neón se leen una vez con `getComputedStyle(document.documentElement)` con respaldo hex. `setSkin` reasigna la paleta y redibuja (también en pausa o tras el fin) sin tocar el estado de juego.
- `Math.random()` solo dentro del motor.
- Listeners de teclado en `window`, registrados en `start()` y quitados en `stop()`. Se ignoran eventos de `input`, `textarea` y `select`, y los eventos con el juego en pausa o terminado. También se escucha `blur` para soltar las teclas.
- `preventDefault()` en `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown` y `Space`, solo con el juego activo.
- `setPaused` y `restart` reinician `lastTime` para evitar saltos de `dt`.
- `onGameOver` protegido con un flag (una vez por partida; se resetea en `restart`).

Cambios en `GamePlayer` para `furia-vial`:

| Elemento                         | Comportamiento                                                    |
| -------------------------------- | ----------------------------------------------------------------- |
| Puntuación, vidas, nivel del HUD | Vienen de `onScore`, `onLives`, `onLevel` (vidas inician en 3)    |
| PAUSA / REANUDAR                 | `setPaused(paused \|\| over)` del handle                          |
| FIN                              | Congela la partida y abre el modal con el puntaje actual          |
| Fin de partida                   | `onGameOver` abre el modal automáticamente, una vez               |
| JUGAR DE NUEVO                   | `restart()` y reinicia puntaje, vidas, nivel, `saved`, error      |
| GUARDAR PUNTUACIÓN               | Igual que hoy: `submitScore({ game: "furia-vial", score, name })` |
| Selector de skin                 | Visible por `skins: true`; guarda en `av_skin_furia-vial`         |
| Juegos no registrados            | Sin cambios (simulación actual)                                   |

## Plan de implementación

Cada paso deja la app compilando y ejecutable (`npm run dev`).

1. Leer en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents`, y `lib/games/salto-orbital/engine.ts` como patrón de skins.
2. Añadir `furia-vial` al final de `GAMES` y `.cover-furia-vial` en `app/globals.css` (carretera en perspectiva con líneas amarillas y dos siluetas de moto, cyan y magenta, con un trazo de bate entre ambas). Comprobar que `/games`, `/juegos/furia-vial` y `/salon` responden 200 y que la Home muestra los mismos 6 juegos.
3. Crear la migración, aplicarla con el MCP de Supabase (`apply_migration`) y renombrar el archivo según la versión de `list_migrations`. Verificar con `execute_sql` que `games` tiene 13 filas.
4. Crear `lib/games/furia-vial/engine.ts`: pista y scroll, moto y entrada, rivales con sus tres IA, bate, obstáculos, vidas e invulnerabilidad, puntaje, combo, niveles, `getPalette(skin)` y `setSkin`. Verificar con `npx tsc --noEmit`.
5. Crear `components/games/furia-vial-canvas.tsx` (`<canvas>` 480×640, CSS fluido con `aspect-ratio: 3 / 4`, motor en `useEffect` con `stop()` en la limpieza, prop `skin` con `setSkin` en efecto aparte) y registrarlo en `lib/games/registry.ts` con `skins: true`.
6. Ajustar `.crt-screen` solo si el canvas 3:4 no cabe centrado a alto completo a 375, 768 y 1280 px (cambios mínimos, sin afectar a otros juegos).
7. Verificación manual en el navegador (teclado, bate y recarga, rivales, pausa, FIN, fin automático, guardado en Supabase, aparición en `/salon` y `/juegos/furia-vial`, skins, reinicio, salir y volver), contraste WCAG ≥ 3:1 de las claves de entidad contra `road` en las tres skins, `npx tsc --noEmit`, `npm run build` y `npm run lint`. Actualizar los criterios de specs previas que fijan recuentos de juegos. Borrar las filas de prueba (`delete from public.scores where player_name like 'TEST\_%'`).

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript y `npm run lint` sin errores.
- [ ] `GAMES` tiene 13 entradas; `furia-vial` es la última y `/games` muestra 13 tarjetas. El chip "VERSUS" deja 2 (DUELO PIXEL, FURIA VIAL).
- [ ] La Home sigue mostrando exactamente las mismas 6 mini-tarjetas (`GAMES.slice(0, 6)`).
- [ ] `/juegos/furia-vial` y `/juegos/furia-vial/jugar` responden 200; la tarjeta usa la portada `cover-furia-vial`.
- [ ] `public.games` tiene 13 filas e incluye `('furia-vial', 'FURIA VIAL', 'VERSUS', 'yellow')`.
- [ ] En `/juegos/furia-vial/jugar` aparece un `<canvas>` de 480×640 lógicos en lugar de la arena decorativa, sin incrementos automáticos de puntaje, y se ve completo en alto dentro del marco del reproductor.
- [ ] `←` `→` mueven la moto lateralmente, `↑` acelera, `↓` frena y `Espacio` golpea con el bate; ninguna de esas teclas desplaza la página.
- [ ] La moto no sale de la carretera; tocar un borde reduce la velocidad al ×0,7 y no quita vida.
- [ ] La velocidad de scroll queda entre ×0,6 y ×1,3 de la base del nivel según `↓` y `↑`.
- [ ] Los tres subtipos de rival aparecen, con la forma descrita y el comportamiento de la tabla; un rival nunca nace dentro de pantalla ni a menos de 120 px de otro en su carril.
- [ ] Adelantar a un rival suma +25 una sola vez por rival; que un rival te adelante y tú lo vuelvas a adelantar no suma de nuevo.
- [ ] El golpe de bate dura 0,25 s, tiene recarga de 1,2 s (un `Espacio` durante la recarga no hace nada) y golpea al rival dentro del alcance del lado correspondiente.
- [ ] Un rival golpeado sale despedido, no hace daño, desaparece a los 2 s y suma +100 × combo; no suma además +25.
- [ ] El combo vale ×1, ×2 y ×3 (tope) con derribos separados por menos de 3 s y vuelve a ×1 tras 3 s sin derribo.
- [ ] Un golpe sin rival en alcance consume la recarga y no suma puntos.
- [ ] Cada 100 px de scroll (10 m) suma +1 al puntaje; el puntaje del HUD coincide con el del motor.
- [ ] Chocar con un rival no derribado o con un cono quita 1 vida (el HUD baja de 3 a 2) y da 2 s de invulnerabilidad con parpadeo; durante ese tiempo no hay más choques con rivales ni conos.
- [ ] Los conos y manchas de aceite no aparecen en el nivel 1 y sí desde el nivel 2; el aceite reduce el control lateral al ×0,3 durante el contacto y 0,7 s después, sin quitar vida.
- [ ] El nivel sube cada 10 adelantamientos + derribos; velocidad y máximo de rivales crecen según la fórmula y dejan de crecer en el nivel 12.
- [ ] Con 0 vidas se abre el modal "FIN DEL JUEGO" con el puntaje final, una sola vez.
- [ ] El canvas usa los colores de la skin activa y no dibuja HUD, puntajes ni textos de fin o pausa.
- [ ] PAUSA congela el juego y muestra "EN PAUSA"; REANUDAR continúa sin saltos. Con pausa, las teclas no actúan.
- [ ] "FIN" abre el modal con el puntaje actual y detiene el juego.
- [ ] En el modal se puede escribir el nombre (incluido el espacio) sin que el juego reaccione ni la página se desplace.
- [ ] Al guardar aparece `▸ PUNTUACIÓN GUARDADA_` y existe la fila en `scores` con `game_id = 'furia-vial'`.
- [ ] Tras guardar, `/salon` muestra la pestaña de FURIA VIAL con la marca (y cuenta en GLOBAL) y `/juegos/furia-vial` la muestra en el top 10, con "Partidas" y "Mejor global" reales.
- [ ] `/salon` muestra GLOBAL más 13 pestañas de juegos.
- [ ] "JUGAR DE NUEVO" reinicia puntaje en 0, 3 vidas, nivel 1 y combo ×1, sin rivales ni obstáculos previos.
- [ ] El selector de skin aparece; las skins neón, retro y clásico dibujan con los valores de la tabla; la elegida se guarda en `localStorage["av_skin_furia-vial"]`, se restaura al recargar y, si falta o es inválida, se usa `neon`.
- [ ] Cambiar de skin durante la partida no la reinicia, no cambia puntaje, vidas ni nivel y no llama a `onGameOver`; en pausa el canvas se redibuja con la nueva skin.
- [ ] En las tres skins, `bike`, `corredor`, `acosador`, `bloqueador`, `cone` y `oil` tienen ratio ≥ 3:1 contra `road` (cálculo WCAG) y ninguna paleta tiene claves vacías.
- [ ] Al pulsar "SALIR" o navegar a otra ruta no queda ningún `requestAnimationFrame` ni listener activo; volver a entrar inicia una partida limpia.
- [ ] En desarrollo (Strict Mode) no se ve el juego duplicado ni la velocidad doble.
- [ ] A 375 px el canvas no provoca scroll horizontal y mantiene la proporción 3:4.
- [ ] `/juegos/asteroids/jugar`, `/juegos/frogger/jugar` y `/juegos/salto-orbital/jugar` siguen funcionando igual y `/juegos/bloque-buster/jugar` sigue simulado.
- [ ] La consola no muestra errores de hidratación en `/games`, `/juegos/furia-vial`, `/juegos/furia-vial/jugar` ni `/salon`.
- [ ] Los criterios de specs previas que citan 12 tarjetas/juegos o 13 pestañas quedan sustituidos por los nuevos recuentos.
- [ ] No quedan filas de prueba (`player_name like 'TEST\_%'`) en `scores`.

## Decisiones

- **Sí:** juego nuevo con id `furia-vial` al final de `GAMES`; no altera la Home ni el orden de las tarjetas, y los mocks no se tocan.
- **No:** reutilizar `duelo-pixel`. Conservaría el recuento, pero mezclaría puntajes simulados con reales.
- **Sí:** motor TypeScript en `lib/games/furia-vial/` con el patrón de SPEC 05 y las skins de SPEC 08–10 (regla: todo juego nuevo trae neón, retro y clásico).
- **No:** copiar assets ni incluir sonido.
- **No:** controles táctiles; van en una spec aparte.
- **Sí:** solo una migración de datos; el leaderboard de SPEC 06 ya es genérico.
- **Sí:** categoría `VERSUS` y color `yellow`. VERSUS solo tiene un juego (`duelo-pixel`, cyan) y el amarillo evoca faros y líneas de carretera sin repetirse en la categoría.
- **Sí:** vista cenital vertical con scroll. Es la más simple de dibujar y de colisionar; la perspectiva queda descartada por coste.
- **Sí:** controles `↑` acelerar / `↓` frenar / `Espacio` bate con selección automática del lado. Un solo botón de acción y sin elegir lado; el golpe en falso consume la recarga completa y se da hacia el último lado de movimiento (supuesto del redactor, no confirmado explícitamente) para evitar spam.
- **Sí:** 3 vidas con invulnerabilidad de 2 s y tocar el borde sin daño. Evita muertes injustas por rozar el borde.
- **No:** barra de salud en vez de vidas; el HUD de React no la soporta.
- **Sí:** rivales que no colisionan entre sí y que no usan bate. Simplifica la IA y el balance; los combates entre rivales quedan para una spec futura.
- **Sí:** cada rival puntúa adelantamiento una sola vez. Evita farmear puntos al ir adelantando y dejándose pasar.
- **Sí:** canvas 480×640 centrado a alto completo, como Frogger.
- **Sí:** paletas definidas en la spec. Los colores de retro y clásico son originales y no imitan consolas ni juegos comerciales.

## Riesgos

| Riesgo                                                                     | Mitigación                                                                                  |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Strict Mode monta el efecto dos veces y duplica bucle y listeners          | `stop()` en la limpieza del `useEffect`; criterio específico.                               |
| `Espacio` activa el botón enfocado o el juego reacciona al escribir        | `preventDefault` con el juego activo; ignorar `input`; devolver el foco al contenedor.      |
| Re-renders de `GamePlayer` a 60 fps                                        | Callbacks solo al cambiar el valor.                                                         |
| `dt` grande al volver de otra pestaña o al reanudar                        | Tope de 50 ms y reinicio de `lastTime` en `setPaused`/`restart`.                            |
| Migración aplicada al proyecto remoto                                      | Es solo un `insert` aditivo; se renombra el archivo según `list_migrations`.                |
| Sin la fila en `games`, `submit_score` rechaza el guardado                 | Paso 3 antes de integrar el canvas; criterio de filas en `games`.                           |
| Añadir un juego rompe criterios con recuentos fijos de specs previas       | Criterio explícito de sustitución.                                                          |
| Canvas vertical recortado por `.crt-screen` (marco 4:3)                    | Paso 6 con verificación a 375, 768 y 1280 px; mismo enfoque que Frogger.                    |
| Dificultad injusta: un rival aparece o cambia de carril encima de la moto  | Nacen fuera de pantalla con hueco mínimo; cambio de carril solo si el destino está libre.   |
| Balance de dificultad (8 rivales en 4 carriles al nivel 12)                | Tope de nivel 12 y de rivales; ajustar constantes con prueba manual.                        |
| Colisiones AABB con rivales en movimiento y derribados                     | Un rival derribado deja de colisionar; invulnerabilidad de 2 s tras recibir daño.           |
| El puntaje podría superar el tope 9 999 999 de `submit_score`              | Con las reglas actuales es prácticamente inalcanzable; se registra como riesgo, sin acción. |
| Skin clásica en grises: la distinción depende de la forma                  | Formas distintas por subtipo; criterio de contraste ≥ 3:1 y revisión visual.                |
| Partículas vivas al cambiar de skin conservan el color con el que nacieron | Es efímero y solo estético; se acepta.                                                      |
| Hidratación: el selector lee `localStorage` tras montar                    | Puede verse un breve parpadeo de `neon`; mismo comportamiento que los demás juegos.         |

## Lo que **no** está en esta spec

- Controles táctiles y soporte móvil real.
- Sonido, música y assets gráficos.
- Cambios de esquema en Supabase, auth real, anti-trampas y rate limit.
- Modificar o eliminar juegos mock.
- Rivales con bate, colisiones entre rivales, power-ups, curvas y vista en perspectiva.
- Otros juegos jugables.
- Tests automatizados.

Cada punto, si llega, va en su propia spec.
