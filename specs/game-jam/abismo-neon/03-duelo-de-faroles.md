# SPEC NN — Juego ABISMO NEÓN (variante 3: duelo de faroles) jugable en Arcade Vault

> **Status:** Propuesta game-jam (tema: "el fondo del mar", variante 3 de 3)
> **Depends on:** SPEC 01 (reproductor `GamePlayer`, `GAMES`, sesión), SPEC 02 (la Home usa `GAMES.slice(0, 6)`), SPEC 05 (patrón de motor y canvas), SPEC 06 (`games`, `scores`, `submit_score`, rankings), SPEC 07 (registro de juegos jugables)
> **Date:** 2026-12-07
> **Objective:** Crear desde cero ABISMO NEÓN, un duelo contra la máquina en el que dos peces farol guían alevines con su luz hasta su gruta, en `/juegos/abismo-neon/jugar` como juego nuevo con id `abismo-neon`, con HUD de React y leaderboard en Supabase.

## Por qué existe esta spec

Esta variante interpreta "el fondo del mar" como **la luz como señuelo**: en la oscuridad abisal los alevines siguen al farol más cercano, y tú compites con otro pez farol por llevarlos a casa y robarle los suyos. Se distingue de las otras dos variantes en que no hay enemigos que dañen ni disparos: hay un rival con el mismo objetivo y la habilidad es pastorear.

Aporta al vault el primer juego jugable de la categoría `VERSUS`.

Desde SPEC 06 el leaderboard es genérico: `submit_score`, `game_ranking`, `global_ranking` y `game_stats` sirven para cualquier `game_id` que exista en `public.games`. Solo hay que sembrar la fila del juego; el Salón y el Detalle ya iteran `GAMES`.

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents` (el motor solo corre en el navegador).

## Alcance

**Dentro:**

- Nuevo juego `abismo-neon` al **final** de `GAMES` (`lib/data.ts`) y su portada CSS `cover-abismo-neon` en `app/globals.css`.
- Migración `supabase/migrations/<version>_juego_abismo_neon.sql` que inserta `abismo-neon` en `public.games`.
- Motor `lib/games/abismo-neon/engine.ts` (TypeScript, sin globals): dos peces farol, alevines, grutas, destello, rondas, IA rival y bucle con `requestAnimationFrame`.
- Componente cliente `components/games/abismo-neon-canvas.tsx` que crea el motor en `useEffect`, lo destruye al desmontar y expone pausa/reinicio.
- Registro en `lib/games/registry.ts` (`startLives: 3`, `usesLives: true`, `usesLevel: true`).
- Canvas limpio: sin HUD ni textos. El tiempo de ronda es una línea que se acorta en el borde superior; las entregas de cada bando son puntos encendidos en su gruta.
- Paleta neón con los tokens del vault y respaldo hexadecimal.
- Teclado: flechas para nadar, `Espacio` destello; `preventDefault` en ambas.
- Escalado responsive (resolución lógica 800×600, CSS fluido 4:3).
- Leaderboard: el modal guarda en `scores` con `game_id = 'abismo-neon'`; aparece en `/salon` y en `/juegos/abismo-neon`.

**Fuera de alcance (specs futuras):**

- Dos jugadores humanos y juego en red.
- Controles táctiles / móvil.
- Sonido, música, sprites e imágenes.
- Reemplazar, renombrar o modificar juegos mock.
- Cambios de esquema en Supabase.
- Convertir en jugables otros juegos.
- Tests automatizados.
- Selector de dificultad y leyenda de controles superpuesta.

## Modelo de datos

Entrada nueva en `GAMES` (interfaz `Juego`, sin cambios de tipo):

```ts
{
  id: "abismo-neon",
  title: "ABISMO NEÓN",
  short: "Guía alevines con tu farol y róbaselos a tu rival.",
  long: "En la oscuridad del abismo, los alevines siguen la luz más cercana. Nada con las flechas, llévalos a tu gruta y lanza un destello con Espacio para arrebatárselos al otro pez farol. Gana la ronda entregando más que él: tres rondas perdidas acaban la partida.",
  cat: "VERSUS",
  cover: "cover-abismo-neon",
  color: "yellow",
}
```

Migración (el nombre de archivo usa la versión que registre la base):

```sql
-- Spec NN: alta del juego abismo-neon en public.games.
insert into public.games (id, title, cat, color) values
  ('abismo-neon', 'ABISMO NEÓN', 'VERSUS', 'yellow');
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

| Tecla     | Acción                           |
| --------- | -------------------------------- |
| Flechas   | Nadar (mantenidas, con diagonal) |
| `Espacio` | Destello, si está recargado      |

Entidades:

- **Pez farol del jugador:** radio 14, empieza en (150, 300). No puede entrar en la gruta rival.
- **Pez farol rival:** radio 14, empieza en (650, 300). No puede entrar en la gruta del jugador.
- **Gruta del jugador:** rectángulo `x` 0–90, `y` 220–380. **Gruta rival:** `x` 710–800, misma `y`.
- **Alevín:** radio 5. Deambula y, dentro del radio de luz de un farol, lo sigue hasta quedar a 20 px.
- **Alevín dorado:** como el alevín, vale 5 veces más.

Constantes del motor:

| Constante               | Valor                                                 |
| ----------------------- | ----------------------------------------------------- |
| `WIDTH` × `HEIGHT`      | 800 × 600                                             |
| `PLAYER_SPEED`          | 220 px/s                                              |
| `LIGHT_RADIUS`          | 90 px                                                 |
| Destello                | radio 170 px durante 1,5 s; recarga 5 s               |
| `FRY_COUNT`             | 24                                                    |
| Velocidad deambulando   | 40 px/s, cambia de rumbo cada 1–2 s, rebota en bordes |
| Velocidad siguiendo     | 150 px/s                                              |
| Reposición              | 1,5 s tras la entrega, en `x` 300–500, `y` 60–540     |
| Dorado                  | aparece cada 15 s; máximo 1 a la vez                  |
| `ROUND_TIME`            | 45 s                                                  |
| `ROUND_PAUSE`           | 2 s                                                   |
| `COMBO_WINDOW` / máximo | 2 s / ×5                                              |
| Velocidad del rival     | `min(240, 150 + 12 × (nivel − 1))` px/s               |
| Reacción del rival      | decide cada `max(0,1, 0,5 − 0,05 × (nivel − 1))` s    |
| `MAX_DT`                | 0,05 s                                                |

Reglas:

- **Atracción:** si dos faroles alcanzan a un alevín, sigue al más cercano; la distancia de un farol en destello cuenta la mitad.
- **Entrega:** un alevín que entra en una gruta cuenta para su dueño y desaparece.
- **Puntos:** cada entrega propia suma `10 × combo` (dorado: `50 × combo`). El combo empieza en 1, sube 1 por cada entrega propia hecha en menos de 2 s desde la anterior (máximo 5) y vuelve a 1 al pasar ese plazo.
- **Fin de ronda a los 45 s:** si el jugador entregó más alevines que el rival, suma `500 × nivel + 20 × diferencia` y sube el nivel; si entregó menos, pierde una vida y repite nivel; si empatan, repite nivel sin cambios. El dorado cuenta como un alevín en este recuento.
- **Nueva ronda:** tras 2 s, faroles en su posición inicial, 24 alevines nuevos, destellos recargados y recuentos a cero.
- **IA rival:** _buscar_ (va al alevín más cercano que no le siga) hasta tener 3 seguidores; entonces _volver_ al centro de su gruta (755, 300) hasta quedar sin seguidores o llegar. Desde el nivel 2 usa destello si hay 3 o más alevines a menos de 170 px.
- **Vidas y fin:** 3 vidas; la partida termina al perder la tercera.

Mapeo de colores: jugador y su gruta `--cyan`, rival y su gruta `--magenta`, alevines `--green`, dorado `--yellow`, línea de tiempo `--yellow`. Los halos de luz usan el color de su pez con baja opacidad. Fondo `#05050f` y `shadowBlur`.

Convenciones:

- Sin variables globales: el estado vive dentro de `createAbismoNeonEngine`.
- `onScore`, `onLives` y `onLevel` solo se invocan al cambiar el valor; los iniciales (0, 3, 1) se emiten en `start`/`restart`.
- Colores leídos una vez con `getComputedStyle(document.documentElement)`, con respaldo hexadecimal.
- `Math.random()` solo dentro del motor.
- Los temporizadores (ronda, destello, combo) avanzan con `dt`, nunca con `setTimeout`, para respetar la pausa.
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
2. Añadir `abismo-neon` al final de `GAMES` y `.cover-abismo-neon` en `app/globals.css` (dos peces farol enfrentados y un banco de alevines entre ambos, al estilo de `.cover-asteroids`). Comprobar que `/games`, `/juegos/abismo-neon` y `/salon` responden 200 y que la Home no cambia.
3. Crear la migración, aplicarla con el MCP de Supabase (`apply_migration`), renombrar el archivo según `list_migrations` y verificar con `execute_sql` que `games` tiene 11 filas.
4. Crear `lib/games/abismo-neon/engine.ts` con movimiento, atracción, entregas y puntuación del jugador, según el contrato y `.claude/skills/nuevo-juego/contrato-motor.md`. Verificar con `npx tsc --noEmit`.
5. Añadir al motor las rondas, las vidas y la IA rival. Verificar con `npx tsc --noEmit`.
6. Crear `components/games/abismo-neon-canvas.tsx` (`<canvas>` 800×600, `aspect-ratio: 4 / 3`, `stop()` en la limpieza) y registrarlo.
7. Ajustar `.crt-screen` solo si el canvas no cabe a 375, 768 y 1280 px.
8. Verificación manual (incluido el equilibrio de la IA en los niveles 1–4, pausa, FIN, guardado, `/salon`, detalle y reinicio), `npm run build` y `npm run lint`. Actualizar los criterios de specs previas con recuentos fijos y borrar las filas de prueba (`delete from public.scores where player_name like 'TEST\_%'`).

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript y `npm run lint` sin errores.
- [ ] `GAMES` tiene 11 entradas; `abismo-neon` es la última y `/games` muestra 11 tarjetas. El chip "VERSUS" deja 2 (DUELO PIXEL, ABISMO NEÓN).
- [ ] La Home sigue mostrando las mismas 6 mini-tarjetas.
- [ ] `/juegos/abismo-neon` y `/juegos/abismo-neon/jugar` responden 200; la tarjeta usa `cover-abismo-neon`.
- [ ] `public.games` tiene 11 filas e incluye `('abismo-neon', 'ABISMO NEÓN', 'VERSUS', 'yellow')`.
- [ ] En el reproductor hay un `<canvas>` de 800×600 lógicos y no hay incrementos automáticos de puntaje.
- [ ] Las flechas mueven tu pez, que no sale del lienzo ni entra en la gruta rival; ni las flechas ni `Espacio` desplazan la página.
- [ ] Un alevín a menos de 90 px de tu pez lo sigue.
- [ ] `Espacio` amplía la luz a 170 px durante 1,5 s y no vuelve a funcionar hasta pasados 5 s.
- [ ] Con dos faroles a igual distancia, el alevín sigue al que está en destello.
- [ ] Una entrega propia suma 10 (dorado 50) por el combo; entregas separadas menos de 2 s suben el combo hasta ×5. El HUD coincide.
- [ ] Las entregas del rival no cambian la puntuación del HUD.
- [ ] Cada gruta muestra tantos puntos encendidos como entregas lleva en la ronda.
- [ ] La ronda dura 45 s y la línea superior se acorta hasta desaparecer.
- [ ] Ganar la ronda suma `500 × nivel + 20 × diferencia` y sube el nivel; perderla resta una vida; empatar no cambia vidas ni nivel.
- [ ] El rival junta alevines y los lleva a su gruta, y es más rápido en cada nivel.
- [ ] La partida termina al perder la tercera ronda.
- [ ] El canvas usa colores neón y no dibuja HUD, puntajes ni textos.
- [ ] PAUSA congela juego y temporizadores y muestra "EN PAUSA"; REANUDAR continúa sin saltos; en pausa las teclas no actúan.
- [ ] Al terminar se abre "FIN DEL JUEGO" con el puntaje final, una sola vez; "FIN" abre el modal con el puntaje actual.
- [ ] En el modal se puede escribir el nombre (incluido el espacio) sin que el juego reaccione.
- [ ] Al guardar aparece `▸ PUNTUACIÓN GUARDADA_` y existe la fila con `game_id = 'abismo-neon'`.
- [ ] `/salon` muestra GLOBAL más 11 pestañas, con la marca en ABISMO NEÓN, y `/juegos/abismo-neon` la lista en el top 10.
- [ ] "JUGAR DE NUEVO" reinicia puntaje 0, 3 vidas, nivel 01 y una ronda nueva.
- [ ] Al salir de la ruta no quedan `requestAnimationFrame` ni listeners; en Strict Mode no hay juego duplicado.
- [ ] A 375 px no hay scroll horizontal y se mantiene 4:3.
- [ ] Asteroids y TORRE NEÓN funcionan igual y `/juegos/bloque-buster/jugar` sigue simulado.
- [ ] La consola no muestra errores de hidratación.
- [ ] Los criterios de specs previas que citan 10 juegos, tarjetas o pestañas quedan sustituidos.
- [ ] No quedan filas de prueba en `scores`.

## Decisiones

- **Sí:** solo se implementa una de las 3 variantes de ABISMO NEÓN; las otras se descartan.
- **Sí:** juego nuevo `abismo-neon` al final de `GAMES`; los mocks (incluido DUELO PIXEL) no se tocan.
- **Sí:** categoría `VERSUS` contra la máquina (sin juegos jugables hoy) y color `yellow`, distinto del `cyan` de DUELO PIXEL.
- **Sí:** rondas de 45 s con vidas. Permiten escalar la IA sin un final fijo.
- **Sí:** puntuar entregas y rondas, con combo. Diferencia marcas entre jugadores que ganan las mismas rondas.
- **Sí:** tiempo y recuentos dibujados como formas. Evita ampliar `GameCallbacks`.
- **Sí:** IA de dos estados con parámetros por nivel. Suficiente y fácil de ajustar.
- **No:** dos jugadores, sonido, assets ni controles táctiles.
- **Sí:** solo una migración de datos; el leaderboard de SPEC 06 ya es genérico.

## Riesgos

| Riesgo                                                     | Mitigación                                                     |
| ---------------------------------------------------------- | -------------------------------------------------------------- |
| Strict Mode duplica bucle y listeners                      | `stop()` en la limpieza del `useEffect`.                       |
| `Espacio` activa el botón enfocado                         | `preventDefault` y foco devuelto al contenedor.                |
| Re-renders a 60 fps                                        | Callbacks solo al cambiar el valor.                            |
| `dt` grande al volver de otra pestaña                      | `MAX_DT`, temporizadores por `dt` y reinicio de `lastTime`.    |
| IA demasiado fácil o imposible                             | Constantes por nivel y paso de verificación de equilibrio.     |
| Acampar junto a la gruta rival o encadenar empates         | El rival entrega al llegar; ajustar atracción al probar.       |
| La IA se queda sin alevines libres                         | Si todos le siguen o no hay ninguno, pasa a _volver_ o espera. |
| Puntaje por encima de 9999999 rechazado por `submit_score` | Requiere muchos más niveles de los que permite la IA.          |
| Migración sobre el proyecto remoto                         | `insert` aditivo.                                              |

## Lo que **no** está en esta spec

- Dos jugadores o juego en red.
- Controles táctiles y soporte móvil.
- Sonido, música y assets gráficos.
- Cambios de esquema en Supabase, auth real, anti-trampas y rate limit.
- Modificar o eliminar juegos mock.
- Otros juegos jugables.
- Tests automatizados.

Cada punto, si llega, va en su propia spec.
