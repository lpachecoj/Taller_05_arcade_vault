# SPEC NN — Juego ABISMO NEÓN (variante 2: defensa por sonar) jugable en Arcade Vault

> **Status:** Propuesta game-jam (tema: "el fondo del mar", variante 2 de 3)
> **Depends on:** SPEC 01 (reproductor `GamePlayer`, `GAMES`, sesión), SPEC 02 (la Home usa `GAMES.slice(0, 6)`), SPEC 05 (patrón de motor y canvas), SPEC 06 (`games`, `scores`, `submit_score`, rankings), SPEC 07 (registro de juegos jugables)
> **Date:** 2026-12-07
> **Objective:** Crear desde cero ABISMO NEÓN, un shooter a oscuras en el que una estación del lecho marino localiza criaturas con sonar y las rechaza con torpedos, en `/juegos/abismo-neon/jugar` como juego nuevo con id `abismo-neon`, con HUD de React y leaderboard en Supabase.

## Por qué existe esta spec

Esta variante interpreta "el fondo del mar" como **oscuridad total**: las criaturas abisales son invisibles salvo cuando un pulso de sonar las ilumina, y el propio pulso las enfurece. Disparar de memoria a lo que no se ve triplica los puntos. Se distingue de las otras dos variantes en que la estación no se mueve (frente a la de inmersión) y no hay rival que compita (frente a la de duelo): el reto es información contra riesgo.

Desde SPEC 06 el leaderboard es genérico: `submit_score`, `game_ranking`, `global_ranking` y `game_stats` sirven para cualquier `game_id` que exista en `public.games`. Solo hay que sembrar la fila del juego; el Salón y el Detalle ya iteran `GAMES`.

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents` (el motor solo corre en el navegador).

## Alcance

**Dentro:**

- Nuevo juego `abismo-neon` al **final** de `GAMES` (`lib/data.ts`) y su portada CSS `cover-abismo-neon` en `app/globals.css`.
- Migración `supabase/migrations/<version>_juego_abismo_neon.sql` que inserta `abismo-neon` en `public.games`.
- Motor `lib/games/abismo-neon/engine.ts` (TypeScript, sin globals): cañón, torpedos, pulso de sonar, tres criaturas, burbujas, oleadas, vidas y bucle con `requestAnimationFrame`.
- Componente cliente `components/games/abismo-neon-canvas.tsx` que crea el motor en `useEffect`, lo destruye al desmontar y expone pausa/reinicio.
- Registro en `lib/games/registry.ts` (`startLives: 3`, `usesLives: true`, `usesLevel: true`).
- Canvas limpio: sin HUD, textos ni overlays. La recarga del sonar se dibuja como un arco en la estación.
- Paleta neón con los tokens del vault y respaldo hexadecimal.
- Teclado: `←`/`→` apuntar, `Espacio` torpedo, `↑` o `X` sonar; `preventDefault` en flechas y `Espacio`.
- Escalado responsive (resolución lógica 800×600, CSS fluido 4:3).
- Leaderboard: el modal guarda en `scores` con `game_id = 'abismo-neon'`; aparece en `/salon` y en `/juegos/abismo-neon`.

**Fuera de alcance (specs futuras):**

- Controles táctiles / móvil.
- Sonido (incluido el "ping" del sonar), música, sprites e imágenes.
- Reemplazar, renombrar o modificar juegos mock.
- Cambios de esquema en Supabase.
- Convertir en jugables otros juegos.
- Tests automatizados.
- Mejoras de la estación, jefes y munición limitada.
- Leyenda de controles superpuesta.

## Modelo de datos

Entrada nueva en `GAMES` (interfaz `Juego`, sin cambios de tipo):

```ts
{
  id: "abismo-neon",
  title: "ABISMO NEÓN",
  short: "Caza a ciegas: tu sonar revela las criaturas, pero las enfurece.",
  long: "Tu estación reposa en el lecho marino, rodeada de oscuridad. Apunta con las flechas, lanza torpedos con Espacio y emite un pulso de sonar con flecha arriba o X para ver lo que se acerca. Acertar a una criatura que no ves triplica los puntos.",
  cat: "SHOOTER",
  cover: "cover-abismo-neon",
  color: "magenta",
}
```

Migración (el nombre de archivo usa la versión que registre la base):

```sql
-- Spec NN: alta del juego abismo-neon en public.games.
insert into public.games (id, title, cat, color) values
  ('abismo-neon', 'ABISMO NEÓN', 'SHOOTER', 'magenta');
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

| Tecla     | Acción                                                |
| --------- | ----------------------------------------------------- |
| `←` / `→` | Girar el cañón (mantenidas)                           |
| `Espacio` | Disparar torpedo (mantenida: repite según la recarga) |
| `↑` o `X` | Emitir pulso de sonar si está recargado               |

Entidades:

- **Estación:** en (400, 560). Cañón con ángulo entre 10° y 170° (90° apunta arriba, `←` lo aumenta); empieza en 90°.
- **Torpedo:** radio 4, recto desde la estación; desaparece al impactar o salir del lienzo.
- **Pulso de sonar:** anillo que crece desde la estación.
- **Criatura:** aparece en `y = −20` con `x` en [40, 760] y avanza hacia la estación. Solo recibe impactos con `y ≥ 0`.

| Criatura       | Radio | Impactos | Puntos | Velocidad base | Movimiento                                       |
| -------------- | ----- | -------- | ------ | -------------- | ------------------------------------------------ |
| Medusa         | 18    | 1        | 100    | 35 px/s        | Recto                                            |
| Anguila        | 14    | 1        | 200    | 55 px/s        | Recto con oscilación lateral de 40 px cada 1,6 s |
| Cría de kraken | 28    | 3        | 400    | 22 px/s        | Recto                                            |

- **Burbuja:** cada criatura deja una cada 0,8 s (radio 2, opacidad 0,25, dura 1 s). Es la única pista cuando está oculta.

Constantes del motor:

| Constante                    | Valor                                                      |
| ---------------------------- | ---------------------------------------------------------- |
| `WIDTH` × `HEIGHT`           | 800 × 600                                                  |
| `TURN_SPEED`                 | 120°/s                                                     |
| `TORPEDO_SPEED`              | 420 px/s                                                   |
| `FIRE_COOLDOWN`              | 0,35 s                                                     |
| `SONAR_COOLDOWN`             | 3 s                                                        |
| `SONAR_SPEED` / radio máximo | 600 px/s / 900 px                                          |
| `REVEAL_TIME`                | 1,2 s (opacidad decreciente)                               |
| Enfurecimiento               | velocidad ×1,35 durante 2 s al ser revelada                |
| `PROXIMITY_RADIUS`           | 90 px: visible sin sonar                                   |
| `HIT_RADIUS` de la estación  | 40 px                                                      |
| Criaturas por oleada         | `min(30, 6 + 2 × nivel)`                                   |
| Intervalo de aparición       | `max(0,6, 2,0 − 0,12 × (nivel − 1))` s                     |
| Multiplicador de velocidad   | `min(2, 1 + 0,07 × (nivel − 1))`                           |
| Mezcla                       | nivel 1: medusas; 2–3: 70/30 anguilas; ≥4: 55/30/15 kraken |
| `WAVE_PAUSE`                 | 2 s                                                        |
| `MAX_DT`                     | 0,05 s                                                     |

Reglas:

- **Revelado:** una criatura se revela cuando el anillo del sonar la alcanza (1,2 s) o está a menos de 90 px de la estación.
- **Puntos:** al destruirla, su valor; **×3** si no estaba revelada en el impacto final.
- **Oleada superada:** cuando han aparecido todas y no queda ninguna: `+250 × nivel`, pausa de 2 s y nivel +1.
- **Vidas:** una criatura a menos de 40 px de la estación resta una vida y desaparece sin puntuar.
- **Fin:** al perder la tercera vida.

Mapeo de colores: estación y cañón `--cyan`, torpedos `--yellow`, anillo de sonar `--green`, medusa `--magenta`, anguila `--green`, kraken `--yellow`, burbujas `--cyan`. Fondo `#05050f` y `shadowBlur` para el brillo.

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
| Puntuación, vidas, nivel del HUD | Vienen de `onScore`, `onLives`, `onLevel` (nivel = oleada)   |
| PAUSA / REANUDAR                 | `setPaused(paused \|\| over)` del handle                     |
| FIN                              | Congela la partida y abre el modal con el puntaje actual     |
| Fin de partida                   | `onGameOver` abre el modal automáticamente, una vez          |
| JUGAR DE NUEVO                   | `restart()` y reinicia puntaje, vidas, nivel, `saved`, error |
| GUARDAR PUNTUACIÓN               | `submitScore({ game: "abismo-neon", score, name })`          |
| Juegos no registrados            | Sin cambios (simulación actual)                              |

## Plan de implementación

Cada paso deja la app compilando y ejecutable (`npm run dev`).

1. Leer en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents`.
2. Añadir `abismo-neon` al final de `GAMES` y `.cover-abismo-neon` en `app/globals.css` (estación en el lecho, anillos de sonar y siluetas de criaturas en neón, al estilo de `.cover-asteroids`). Comprobar que `/games`, `/juegos/abismo-neon` y `/salon` responden 200 y que la Home no cambia.
3. Crear la migración, aplicarla con el MCP de Supabase (`apply_migration`), renombrar el archivo según `list_migrations` y verificar con `execute_sql` que `games` tiene 11 filas.
4. Crear `lib/games/abismo-neon/engine.ts` según el contrato y el checklist de `.claude/skills/nuevo-juego/contrato-motor.md`. Verificar con `npx tsc --noEmit`.
5. Crear `components/games/abismo-neon-canvas.tsx` (`<canvas>` 800×600, `aspect-ratio: 4 / 3`, `stop()` en la limpieza) y registrarlo.
6. Ajustar `.crt-screen` solo si el canvas no cabe a 375, 768 y 1280 px.
7. Verificación manual (teclado, pausa, FIN, fin automático, guardado, `/salon`, detalle, reinicio, salir y volver), `npm run build` y `npm run lint`. Actualizar los criterios de specs previas con recuentos fijos y borrar las filas de prueba (`delete from public.scores where player_name like 'TEST\_%'`).

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript y `npm run lint` sin errores.
- [ ] `GAMES` tiene 11 entradas; `abismo-neon` es la última y `/games` muestra 11 tarjetas. El chip "SHOOTER" deja 4 (INVASORES, ROCAS, ASTEROIDS, ABISMO NEÓN).
- [ ] La Home sigue mostrando las mismas 6 mini-tarjetas.
- [ ] `/juegos/abismo-neon` y `/juegos/abismo-neon/jugar` responden 200; la tarjeta usa `cover-abismo-neon`.
- [ ] `public.games` tiene 11 filas e incluye `('abismo-neon', 'ABISMO NEÓN', 'SHOOTER', 'magenta')`.
- [ ] En el reproductor hay un `<canvas>` de 800×600 lógicos y no hay incrementos automáticos de puntaje.
- [ ] `←`/`→` giran el cañón sin salir del rango 10°–170°; ni las flechas ni `Espacio` desplazan la página.
- [ ] `Espacio` dispara como máximo un torpedo cada 0,35 s.
- [ ] `↑` y `X` emiten un pulso, como máximo uno cada 3 s.
- [ ] Una criatura lejana es invisible (solo burbujas) y el pulso la muestra durante 1,2 s.
- [ ] Una criatura revelada por el sonar avanza un 35 % más rápido durante 2 s.
- [ ] Toda criatura a menos de 90 px de la estación es visible.
- [ ] Destruir una medusa, anguila o kraken revelados suma 100, 200 o 400; ocultos, 300, 600 o 1200. El HUD coincide.
- [ ] El kraken necesita 3 impactos.
- [ ] Superar una oleada suma `250 × nivel` y sube el nivel en 1; las anguilas aparecen desde el nivel 2 y los krakens desde el 4.
- [ ] Una criatura que llega a la estación resta una vida y desaparece sin sumar puntos.
- [ ] La partida termina al perder la tercera vida.
- [ ] El canvas usa colores neón y no dibuja HUD, puntajes ni textos.
- [ ] PAUSA congela el juego y muestra "EN PAUSA"; REANUDAR continúa sin saltos; en pausa las teclas no actúan.
- [ ] Al terminar se abre "FIN DEL JUEGO" con el puntaje final, una sola vez; "FIN" abre el modal con el puntaje actual.
- [ ] En el modal se puede escribir el nombre (incluido el espacio y la X) sin que el juego reaccione.
- [ ] Al guardar aparece `▸ PUNTUACIÓN GUARDADA_` y existe la fila con `game_id = 'abismo-neon'`.
- [ ] `/salon` muestra GLOBAL más 11 pestañas, con la marca en ABISMO NEÓN, y `/juegos/abismo-neon` la lista en el top 10.
- [ ] "JUGAR DE NUEVO" reinicia puntaje 0, 3 vidas, nivel 01, cañón a 90° y sin criaturas.
- [ ] Al salir de la ruta no quedan `requestAnimationFrame` ni listeners; en Strict Mode no hay juego duplicado.
- [ ] A 375 px no hay scroll horizontal y se mantiene 4:3.
- [ ] Asteroids y TORRE NEÓN funcionan igual y `/juegos/bloque-buster/jugar` sigue simulado.
- [ ] La consola no muestra errores de hidratación.
- [ ] Los criterios de specs previas que citan 10 juegos, tarjetas o pestañas quedan sustituidos.
- [ ] No quedan filas de prueba en `scores`.

## Decisiones

- **Sí:** solo se implementa una de las 3 variantes de ABISMO NEÓN; las otras se descartan.
- **Sí:** juego nuevo `abismo-neon` al final de `GAMES`; los mocks no se tocan.
- **Sí:** categoría `SHOOTER` y color `magenta`, que lo distingue de Asteroids (`cyan`).
- **Sí:** el sonar enfurece a las criaturas y el acierto a ciegas triplica. Sin coste, se usaría siempre.
- **Sí:** burbujas como pista. Evita que disparar a ciegas sea puro azar.
- **Sí:** estación fija. Diferencia el juego de Asteroids y concentra la atención en la información.
- **No:** munición limitada; la recarga basta para impedir la ráfaga continua.
- **No:** sonido, assets ni controles táctiles.
- **Sí:** solo una migración de datos; el leaderboard de SPEC 06 ya es genérico.

## Riesgos

| Riesgo                                                       | Mitigación                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| Strict Mode duplica bucle y listeners                        | `stop()` en la limpieza del `useEffect`.                     |
| `Espacio` activa el botón enfocado                           | `preventDefault` y foco devuelto al contenedor.              |
| Re-renders a 60 fps                                          | Callbacks solo al cambiar el valor.                          |
| `dt` grande al volver de otra pestaña                        | `MAX_DT` y reinicio de `lastTime`.                           |
| Disparar en abanico sin sonar domina la puntuación           | La recarga de 0,35 s limita la cobertura; ajustar al probar. |
| La oscuridad resulta frustrante en pantallas con poco brillo | Burbujas, radio de proximidad y niveles iniciales lentos.    |
| Puntaje por encima de 9999999 rechazado por `submit_score`   | Solo alcanzable en partidas de muchas decenas de oleadas.    |
| Migración sobre el proyecto remoto                           | `insert` aditivo.                                            |

## Lo que **no** está en esta spec

- Controles táctiles y soporte móvil.
- Sonido, música y assets gráficos.
- Cambios de esquema en Supabase, auth real, anti-trampas y rate limit.
- Modificar o eliminar juegos mock.
- Otros juegos jugables.
- Tests automatizados.

Cada punto, si llega, va en su propia spec.
