# SPEC 05 — Juego Asteroids jugable en Arcade Vault

> **Status:** implementado
> **Depends on:** SPEC 01 (reproductor `GamePlayer`, `GAMES`, sesión y `av_scores`), SPEC 02 (la Home usa `GAMES.slice(0, 6)`)
> **Date:** 2026-12-02
> **Objective:** Portar el juego `references/started-games/02-asteroids` a TypeScript como un motor en `lib/` y mostrarlo en el reproductor de `/juegos/asteroids/jugar` como un juego nuevo con id `asteroids`, con estética neón y el HUD de React, mientras los demás juegos siguen simulados.

## Por qué existe esta spec

Hasta ahora el reproductor (`components/game-player.tsx`) solo simula: suma puntaje con `setInterval` y dibuja una arena decorativa. El juego de referencia (`game.js`, ~510 líneas, canvas 800×600, sin dependencias) usa variables globales, `document.getElementById('canvas')` y `window.addEventListener`, así que no puede incrustarse tal cual en un componente React (se montaría y desmontaría varias veces, filtraría listeners y no podría comunicarse con el HUD). Hay que encapsularlo como motor con ciclo de vida y conectarlo al reproductor existente.

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents` (el motor solo corre en el navegador).

El README del original no menciona el **power-up de triple disparo**, pero `game.js` lo implementa (`PowerUp`, `ship.tripleShot`). Se porta tal cual.

## Alcance

**Dentro:**

- Nuevo juego `asteroids` en `GAMES` (`lib/data.ts`), añadido **al final** del arreglo, y su portada CSS `cover-asteroids` en `app/globals.css`.
- Motor `lib/games/asteroids/engine.ts` (TypeScript, sin globals): clases `Bullet`, `Asteroid`, `Ship`, `Particle`, `PowerUp`, bucle con `requestAnimationFrame`, colisiones, niveles, vidas, puntos y triple disparo, portados de `game.js`.
- Componente cliente `components/games/asteroids-canvas.tsx` que crea el motor en `useEffect`, lo destruye al desmontar y expone pausa/reinicio.
- Integración con `GamePlayer`: para `game.id === "asteroids"` renderiza el canvas en lugar de la arena decorativa y usa puntaje, vidas y nivel reales en el HUD de React. PAUSA, FIN, "JUGAR DE NUEVO" y el modal "FIN DEL JUEGO" con guardado en `av_scores` funcionan con el motor.
- Canvas limpio: se elimina el HUD y el overlay "GAME OVER" que el original dibujaba en el canvas (los muestra React).
- Paleta neón tomada de los tokens del vault (`--cyan`, `--magenta`, `--yellow`, `--green`) en lugar de blanco/negro.
- Teclado: `←` `→` rotar, `↑` propulsar, `Espacio` disparar; `preventDefault` para que no desplacen la página.
- Escalado responsive del canvas (resolución lógica fija 800×600, tamaño CSS fluido con proporción 4:3).

**Fuera de alcance (specs futuras):**

- Controles táctiles / móvil (en pantallas táctiles el juego se muestra pero no se controla).
- Sonido y música.
- OVNIs enemigos (la descripción de `ROCAS` los menciona, pero el original no los tiene).
- Puntajes en base de datos o Supabase; el guardado sigue en `localStorage` (`av_scores`).
- Leer `av_scores` en el Salón o en el Detalle (sigue como en SPEC 01).
- Convertir los demás juegos en jugables.
- Reemplazar o eliminar el juego mock `ROCAS`.
- Tests automatizados.

## Modelo de datos

Entrada nueva en `GAMES` (misma interfaz `Juego`, sin cambios de tipo):

```ts
{
  id: "asteroids",
  title: "ASTEROIDS",
  short: "Pilota tu nave y pulveriza el campo de asteroides.",
  long: "Una nave solitaria flota en un espacio sin bordes: lo que sale por un lado reaparece por el otro. Rota, propulsa y dispara para partir rocas grandes en medianas y pequeñas, recoge el triple disparo y sobrevive con tres vidas.",
  cat: "SHOOTER",
  cover: "cover-asteroids",
  color: "cyan",
  best: 0,
  plays: "0",
}
```

`best` y `plays` son datos mock de la ficha (el juego es nuevo; sin puntajes reales). Si en la implementación `0` rompe el formato de la ficha, se usa un valor mock plausible y se registra en Decisiones.

Contrato del motor (`lib/games/asteroids/engine.ts`):

```ts
export interface AsteroidsCallbacks {
  onScore(score: number): void;
  onLives(lives: number): void;
  onLevel(level: number): void;
  onGameOver(finalScore: number): void; // se llama una sola vez por partida
}

export interface AsteroidsEngine {
  start(): void; // inicia partida y bucle
  restart(): void; // reinicia estado (puntos 0, 3 vidas, nivel 1)
  setPaused(paused: boolean): void;
  stop(): void; // cancela rAF y quita listeners
}

export function createAsteroidsEngine(
  canvas: HTMLCanvasElement,
  callbacks: AsteroidsCallbacks,
): AsteroidsEngine;
```

Constantes portadas sin cambios de jugabilidad: canvas 800×600, `RADII`/`SPEEDS`/`POINTS` por tamaño (1 pequeño, 2 mediano, 3 grande; puntos 100/50/20), 3 vidas, invencibilidad al reaparecer, `POWERUP_DROP_CHANCE = 0.15`, `POWERUP_DURATION = 5`, `POWERUP_TTL = 12`, `TRIPLE_SPREAD = 0.18`, `dt` máximo de 50 ms, colisión nave-asteroide con `radius * 0.82`.

Convenciones:

- Sin variables globales: el estado vive dentro de la función `createAsteroidsEngine`.
- Los callbacks solo se invocan cuando el valor cambia (no 60 veces por segundo), para no re-renderizar `GamePlayer` en cada frame.
- Los colores se leen una vez con `getComputedStyle(document.documentElement)` al crear el motor, con un valor hexadecimal de respaldo por token.
- `Math.random()` solo se usa dentro del motor, que corre únicamente en el cliente (tras `useEffect`), así que no hay riesgo de hidratación.
- Los listeners de teclado van en `window`, se registran en `start()` y se quitan en `stop()`. Se ignoran los eventos cuyo `target` sea `input`, `textarea` o `select` (el campo de nombre del modal) y mientras el juego está en pausa o terminado.
- Se llama `preventDefault()` en `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown` y `Space` solo cuando el juego está activo.

Cambios en `GamePlayer`:

| Elemento                         | Comportamiento con `asteroids`                                               |
| -------------------------------- | ---------------------------------------------------------------------------- |
| Puntuación, vidas, nivel del HUD | Vienen de `onScore`, `onLives`, `onLevel` (no del `setInterval`)             |
| Vidas                            | `"♥ ".repeat(lives)`; 0 vidas muestra `—` o vacío sin romper el alto del HUD |
| PAUSA / REANUDAR                 | Llama `engine.setPaused`                                                     |
| FIN                              | Detiene la partida y abre el modal con el puntaje actual                     |
| Fin por 0 vidas                  | `onGameOver` abre el modal automáticamente                                   |
| JUGAR DE NUEVO                   | `engine.restart()` y reinicia puntaje, vidas, nivel, `saved`                 |
| GUARDAR PUNTUACIÓN               | Igual que hoy: `saveScore({ game: "asteroids", score, name })`               |
| Otros juegos                     | Sin cambios (simulación actual)                                              |

## Plan de implementación

Cada paso deja la app compilando y ejecutable (`npm run dev`).

1. Leer en `node_modules/next/dist/docs/01-app/` las guías de Client Components y de `cacheComponents`; confirmar que un componente cliente con `useEffect` y `<canvas>` no requiere ajustes en `app/juegos/[id]/jugar/page.tsx`. Leer completo `references/started-games/02-asteroids/game.js` (clases `Ship`, `Asteroid`, `PowerUp`).
2. Añadir la entrada `asteroids` al final de `GAMES` en `lib/data.ts` y la clase `.cover-asteroids` en `app/globals.css` (fondo espacial con siluetas de rocas y nave en neón, siguiendo el estilo de `.cover-rocas`). Comprobar que `/games`, `/juegos/asteroids` y `/salon` responden 200 y que la Home sigue mostrando los mismos 6 primeros juegos.
3. Crear `lib/games/asteroids/engine.ts` portando `game.js` según el contrato: clases tipadas, estado encapsulado, entrada con `keys`/`justPressed`, `start/restart/setPaused/stop`, paleta neón, sin HUD ni overlay en el canvas. Verificar con `npx tsc --noEmit`.
4. Crear `components/games/asteroids-canvas.tsx`: `<canvas width={800} height={600}>` con CSS fluido (`width: 100%`, `aspect-ratio: 4 / 3`), crea el motor en `useEffect`, llama `stop()` en la limpieza (React Strict Mode monta dos veces en desarrollo) y expone `restart`/`setPaused` vía `ref` o props.
5. Integrar en `components/game-player.tsx`: rama para `game.id === "asteroids"` con estado de `score`, `lives`, `level`; desactivar el `setInterval` simulado solo para ese juego; conectar PAUSA, FIN, `onGameOver` y "JUGAR DE NUEVO". Mantener intacta la rama de los otros 8 juegos.
6. Ajustar el contenedor `.crt-screen` para que el canvas 4:3 quepa sin desbordar a 375 px, 768 px y 1280 px (cambios mínimos de CSS, sin tocar los demás juegos).
7. Verificación manual en el navegador (teclado, pausa, FIN, fin por vidas, guardado, reinicio, navegar fuera y volver) y `npm run build` + `npm run lint`. Actualizar los criterios de SPEC 01/02 que fijan "8 tarjetas" (ver criterios).

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript y `npm run lint` sin errores.
- [ ] `GAMES` tiene 10 entradas; `asteroids` es la penúltima (le sigue `torre-neon`, SPEC 07) y `/games` muestra 10 tarjetas. El chip "SHOOTER" deja 3 (INVASORES, ROCAS, ASTEROIDS). _(Actualizado: con SALTO ORBITAL y FURIA VIAL el catálogo tiene 13 juegos; ARCADE deja 6, VERSUS deja 2 y el Salón, GLOBAL + 13 pestañas.)_
- [ ] La Home sigue mostrando exactamente 6 mini-tarjetas y son las mismas de antes (`GAMES.slice(0, 6)`).
- [ ] `/juegos/asteroids` y `/juegos/asteroids/jugar` responden 200; la tarjeta usa la portada `cover-asteroids`.
- [ ] En `/juegos/asteroids/jugar` aparece un `<canvas>` de 800×600 lógicos en lugar de la arena decorativa y no hay incrementos automáticos de puntaje.
- [ ] `←`/`→` rotan la nave, `↑` la propulsa y `Espacio` dispara; ninguna de esas teclas desplaza la página.
- [ ] Los bordes son toroidales: una nave, bala o asteroide que sale por un lado reaparece por el opuesto.
- [ ] Un asteroide grande da 20 puntos y se parte en medianos; uno mediano da 50 y se parte en pequeños; uno pequeño da 100 y no se parte. El puntaje del HUD coincide.
- [ ] La partida empieza con 3 vidas; al chocar baja una vida en el HUD, la nave reaparece tras ~2 s con invencibilidad parpadeante.
- [ ] Al destruir todos los asteroides el nivel del HUD sube en 1 y aparecen `3 + nivel` asteroides grandes.
- [ ] El power-up de triple disparo aparece, se recoge al tocarlo y la nave dispara 3 balas abiertas durante 5 s.
- [ ] El canvas usa los colores neón del vault y no dibuja ningún HUD ni texto "GAME OVER".
- [ ] PAUSA congela el juego (nave, asteroides y balas dejan de moverse) y muestra el overlay "EN PAUSA"; REANUDAR lo continúa sin saltos. Con pausa, las teclas no mueven la nave.
- [ ] Al perder la última vida se abre el modal "FIN DEL JUEGO" con el puntaje final, una sola vez.
- [ ] "FIN" abre el modal con el puntaje actual y detiene el juego.
- [ ] En el modal se puede escribir el nombre (incluido el espacio) sin disparar ni desplazar; "GUARDAR PUNTUACIÓN" ya no escribe en `av_scores`: criterio reemplazado por SPEC 06 (se guarda en Supabase con `game_id = 'asteroids'`).
- [ ] "JUGAR DE NUEVO" reinicia puntaje en 0, 3 vidas, nivel 1 y nuevos asteroides.
- [ ] Al pulsar "SALIR" o navegar a otra ruta no queda ningún bucle `requestAnimationFrame` ni listener activo (el motor llama `stop()`); volver a entrar inicia una partida limpia.
- [ ] En desarrollo (Strict Mode) no se ven dos naves ni la velocidad duplicada.
- [ ] A 375 px el canvas no provoca scroll horizontal y mantiene la proporción 4:3.
- [ ] Los otros 8 juegos siguen en simulación y `/juegos/bloque-buster/jugar` se comporta igual que antes.
- [ ] La consola no muestra errores de hidratación en `/games`, `/juegos/asteroids` ni `/juegos/asteroids/jugar`.
- [ ] Los criterios de SPEC 01 y 02 que citan "8 tarjetas" en la Biblioteca quedan sustituidos por 9, y el chip "SHOOTER" por 3.

## Decisiones

- **Sí:** juego nuevo con id `asteroids`, como pidió el usuario, y los demás siguen simulados. Es independiente del mock `ROCAS`, que no se toca.
- **No:** reutilizar `rocas`. Habría evitado cambiar el recuento de juegos, pero el usuario eligió un juego nuevo.
- **Sí:** motor TypeScript en `lib/games/asteroids/` + componente React. Permite ciclo de vida limpio (`stop()`), comunicación con el HUD y tipado.
- **No:** copiar `game.js` a `public/` en un iframe. Más rápido, pero no se integra con puntaje, pausa ni el modal de guardado, y no es TypeScript.
- **Sí:** HUD de React y canvas limpio. Un solo HUD consistente con el resto del vault y reutiliza el modal de guardado ya existente.
- **No:** canvas autónomo con su propio HUD y "GAME OVER" dibujados. Duplicaría controles y dejaría sin uso la barra del reproductor.
- **Sí:** estética neón con los tokens del vault. Coherencia visual con la app; el original en blanco sobre negro se descarta.
- **Sí:** triple disparo incluido, aunque el README no lo documente, porque existe en `game.js`.
- **Sí:** teclado con `preventDefault`. Sin esto, `Espacio` y las flechas desplazan la página mientras se juega.
- **No:** controles táctiles. Amplían el alcance (nuevos componentes y estilos) y van en una spec aparte.
- **Sí:** `asteroids` va al final de `GAMES`. No altera los 6 de la Home ni el orden de las tarjetas existentes.
- **Sí:** categoría `SHOOTER` y color `cyan`. Es el género más cercano y el color no choca con `ROCAS` (amarillo).
- **Sí:** guardado solo en `av_scores`, sin Supabase. Consistente con SPEC 04, que dejó los puntajes en `localStorage`.

## Riesgos

| Riesgo                                                                                  | Mitigación                                                                                                                                                  |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React Strict Mode monta el efecto dos veces y duplica bucle y listeners                 | `stop()` en la limpieza del `useEffect`; criterio de aceptación específico.                                                                                 |
| `Espacio` activa el botón enfocado (PAUSA, FIN) o dispara mientras se escribe el nombre | `preventDefault` cuando el juego está activo; el motor ignora eventos de `input`; tras pulsar un botón del HUD se devuelve el foco al contenedor del juego. |
| Re-renders de `GamePlayer` a 60 fps por callbacks                                       | Los callbacks solo se llaman al cambiar el valor.                                                                                                           |
| `dt` grande al volver de otra pestaña                                                   | Se mantiene el tope de 50 ms del original; además `setPaused` reinicia `lastTime` para evitar un salto al reanudar.                                         |
| Colores de tokens CSS no disponibles al crear el motor                                  | Valores hexadecimales de respaldo por token.                                                                                                                |
| Añadir un 9.º juego rompe criterios previos de SPEC 01/02                               | El último criterio los sustituye explícitamente; la Home no cambia al estar el juego al final.                                                              |
| El canvas 4:3 no encaja en `.crt-screen` en móvil                                       | Paso 6 dedicado y criterio a 375 px.                                                                                                                        |
| Sin controles táctiles, en móvil el juego no se puede jugar                             | Declarado fuera de alcance; queda para una spec futura.                                                                                                     |

## Lo que **no** está en esta spec

- Controles táctiles y soporte móvil real.
- Sonido y música.
- OVNIs enemigos.
- Puntajes en Supabase y lectura de `av_scores` en el Salón/Detalle.
- Juegos reales distintos de Asteroids (Tetris, Arkanoid, etc.).
- Eliminar o renombrar el juego mock `ROCAS`.
- Tests automatizados.

Cada punto, si llega, va en su propia spec.
