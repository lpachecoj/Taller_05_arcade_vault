# SPEC {{NN}} — Juego {{TITLE}} jugable en Arcade Vault

> **Status:** Draft
> **Depends on:** SPEC 01 (reproductor `GamePlayer`, `GAMES`, sesión), SPEC 02 (la Home usa `GAMES.slice(0, 6)`), SPEC 05 (patrón de motor y canvas), SPEC 06 (`games`, `scores`, `submit_score`, rankings){{DEPENDENCIAS_EXTRA}}
> **Date:** {{FECHA}}
> **Objective:** {{OBJETIVO_UNA_FRASE}}

<!-- Ejemplo de objetivo: "Portar references/started-games/03-tetris a TypeScript como motor en lib/ y mostrarlo en /juegos/tetris/jugar como juego nuevo con id tetris, con HUD de React y leaderboard en Supabase, mientras los demás juegos siguen como están." -->

## Por qué existe esta spec

{{ORIGEN}}
<!-- Si viene de referencia: tamaño de game.js, qué usa (globals, document.getElementById, window.addEventListener, HUD dibujado, assets) y por qué no puede incrustarse tal cual en React. Si es desde cero: la idea del juego y qué aporta al vault. -->

Desde SPEC 06 el leaderboard ya es genérico: `submit_score`, `game_ranking`, `global_ranking` y `game_stats` sirven para cualquier `game_id` que exista en `public.games`. Por eso esta spec solo necesita sembrar la fila del juego; el Salón (`app/salon/page.tsx`, `components/hall-of-fame.tsx`) y el Detalle ya iteran `GAMES`.

{{FUNCIONES_NO_DOCUMENTADAS}}
<!-- p. ej. "El README no menciona X, pero game.js lo implementa. Se porta tal cual." Borrar si no aplica. -->

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents` (el motor solo corre en el navegador).

## Alcance

**Dentro:**

- Nuevo juego `{{ID}}` en `GAMES` (`lib/data.ts`), añadido **al final** del arreglo, y su portada CSS `cover-{{ID}}` en `app/globals.css`.
- Migración `supabase/migrations/<version>_juego_{{ID_SNAKE}}.sql` que inserta `{{ID}}` en `public.games`.
- Motor `lib/games/{{ID}}/engine.ts` (TypeScript, sin globals): {{ENTIDADES_Y_SISTEMAS}}, bucle con `requestAnimationFrame`{{PORTADOS_DE}}.
- Componente cliente `components/games/{{ID}}-canvas.tsx` que crea el motor en `useEffect`, lo destruye al desmontar y expone pausa/reinicio.
- [CONDICIONAL: solo si no existe `lib/games/registry.ts`] Refactor a registro de juegos jugables: `lib/games/types.ts` (contrato común), `lib/games/registry.ts`, y `GamePlayer` usa el registro en lugar de la rama `isAsteroids`. Asteroids se migra al registro sin cambios de comportamiento.
- Registro de `{{ID}}` en `lib/games/registry.ts` (`usesLives: {{USES_LIVES}}`, `usesLevel: {{USES_LEVEL}}`).
- Canvas limpio: sin HUD, textos de puntaje ni overlays de fin o pausa (los muestra React).
- Paleta neón con los tokens del vault (`--cyan`, `--magenta`, `--yellow`, `--green`) y respaldo hexadecimal.
- Teclado: {{CONTROLES}}; `preventDefault` para que no desplacen la página.
- Escalado responsive (resolución lógica fija {{W}}×{{H}}, tamaño CSS fluido con proporción {{RATIO}}).
- Leaderboard: guardar desde el modal escribe en `scores` con `game_id = '{{ID}}'`; aparece en `/salon` (pestaña propia y GLOBAL) y en `/juegos/{{ID}}`.

**Fuera de alcance (specs futuras):**

- Controles táctiles / móvil (en pantallas táctiles se muestra pero no se controla).
- Sonido, música, sprites e imágenes del original (se dibuja todo en canvas).
- Reemplazar, renombrar o modificar juegos mock{{MOCK_RELACIONADO}}.
- Cambios de esquema en Supabase (tablas, vistas, `submit_score`).
- Convertir en jugables otros juegos.
- Tests automatizados.
{{FUERA_EXTRA}}

## Modelo de datos

Entrada nueva en `GAMES` (misma interfaz `Juego`, sin cambios de tipo):

```ts
{
  id: "{{ID}}",
  title: "{{TITLE}}",
  short: "{{SHORT}}",
  long: "{{LONG}}",
  cat: "{{CAT}}",
  cover: "cover-{{ID}}",
  color: "{{COLOR}}",
}
```

Migración (el nombre de archivo usa la versión que registre la base):

```sql
-- Spec {{NN}}: alta del juego {{ID}} en public.games.
insert into public.games (id, title, cat, color) values
  ('{{ID}}', '{{TITLE}}', '{{CAT}}', '{{COLOR}}');
```

Contrato del motor (`lib/games/{{ID}}/engine.ts`), según `.claude/skills/nuevo-juego/contrato-motor.md`:

```ts
import type { GameCallbacks, GameEngine } from "@/lib/games/types";

export function create{{PASCAL}}Engine(
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
): GameEngine; // start, restart, setPaused, stop
```

[CONDICIONAL: refactor a registro] Contrato común (`lib/games/types.ts`) y registro (`lib/games/registry.ts`):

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

Constantes portadas sin cambios de jugabilidad: {{CONSTANTES}}, `dt` máximo de 50 ms.

Convenciones (comunes a todos los motores):

- Sin variables globales: el estado vive dentro de `create{{PASCAL}}Engine`.
- Los callbacks solo se invocan cuando el valor cambia (no en cada frame).
- Los colores se leen una vez con `getComputedStyle(document.documentElement)` con respaldo hexadecimal.
- `Math.random()` solo dentro del motor (corre tras `useEffect`): sin riesgo de hidratación.
- Listeners de teclado en `window`, registrados en `start()` y quitados en `stop()`. Se ignoran eventos cuyo `target` sea `input`, `textarea` o `select`, y mientras el juego está en pausa o terminado.
- `preventDefault()` en {{TECLAS_PREVENT}} solo con el juego activo.
- `setPaused` y `restart` reinician `lastTime` para evitar saltos de `dt`.

Cambios en `GamePlayer` para `{{ID}}`:

| Elemento                         | Comportamiento                                                |
| -------------------------------- | ------------------------------------------------------------- |
| Puntuación, vidas, nivel del HUD | Vienen de `onScore`, `onLives`, `onLevel` {{HUD_NOTAS}}       |
| PAUSA / REANUDAR                 | `setPaused(paused \|\| over)` del handle                      |
| FIN                              | Congela la partida y abre el modal con el puntaje actual      |
| Fin de partida                   | `onGameOver` abre el modal automáticamente, una vez           |
| JUGAR DE NUEVO                   | `restart()` y reinicia puntaje, vidas, nivel, `saved`, error  |
| GUARDAR PUNTUACIÓN               | Igual que hoy: `submitScore({ game: "{{ID}}", score, name })` |
| Juegos no registrados            | Sin cambios (simulación actual)                               |

## Plan de implementación

Cada paso deja la app compilando y ejecutable (`npm run dev`).

1. Leer en `node_modules/next/dist/docs/01-app/` las guías de Client Components y `cacheComponents`. {{LEER_REFERENCIA}}
   <!-- Si viene de referencia: "Leer completo references/started-games/{{CARPETA}}/game.js (y auxiliares)." -->
2. Añadir `{{ID}}` al final de `GAMES` y `.cover-{{ID}}` en `app/globals.css` (siluetas en neón al estilo de `.cover-asteroids`). Comprobar que `/games`, `/juegos/{{ID}}` y `/salon` responden 200 y que la Home muestra los mismos 6 juegos.
3. Crear la migración que inserta `{{ID}}` en `public.games`, aplicarla con el MCP de Supabase (`apply_migration`) y renombrar el archivo según la versión de `list_migrations`. Verificar con `execute_sql` que `games` tiene {{N_MAS_1}} filas.
4. [CONDICIONAL] Refactor a registro: crear `lib/games/types.ts` y `lib/games/registry.ts`, adaptar `AsteroidsCanvas` al contrato común y reemplazar la rama `isAsteroids` de `components/game-player.tsx` por `GAME_REGISTRY[game.id]`. Verificar que Asteroids se comporta igual (pausa, FIN, fin por vidas, guardado, reinicio) y que `bloque-buster` sigue simulado.
5. Crear `lib/games/{{ID}}/engine.ts` según el contrato y el checklist de `contrato-motor.md`. Verificar con `npx tsc --noEmit`.
6. Crear `components/games/{{ID}}-canvas.tsx` (`<canvas>` de {{W}}×{{H}} lógicos, CSS fluido con `aspect-ratio: {{RATIO_CSS}}`, motor en `useEffect` con `stop()` en la limpieza) y registrarlo en `lib/games/registry.ts`.
7. Ajustar `.crt-screen` solo si el canvas {{RATIO}} no cabe a 375, 768 y 1280 px (cambios mínimos, sin afectar a otros juegos).
8. Verificación manual en el navegador (teclado, pausa, FIN, fin automático, guardado en Supabase, aparición en `/salon` y `/juegos/{{ID}}`, reinicio, salir y volver), `npm run build` y `npm run lint`. Actualizar los criterios de specs previas que fijan recuentos de juegos. Borrar las filas de prueba (`delete from public.scores where player_name like 'TEST\_%'`).

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript y `npm run lint` sin errores.
- [ ] `GAMES` tiene {{N_MAS_1}} entradas; `{{ID}}` es la última y `/games` muestra {{N_MAS_1}} tarjetas. El chip "{{CAT}}" deja {{RECUENTO_CAT}} ({{LISTA_CAT}}).
- [ ] La Home sigue mostrando exactamente las mismas 6 mini-tarjetas (`GAMES.slice(0, 6)`).
- [ ] `/juegos/{{ID}}` y `/juegos/{{ID}}/jugar` responden 200; la tarjeta usa la portada `cover-{{ID}}`.
- [ ] `public.games` tiene {{N_MAS_1}} filas e incluye `('{{ID}}', '{{TITLE}}', '{{CAT}}', '{{COLOR}}')`.
- [ ] En `/juegos/{{ID}}/jugar` aparece un `<canvas>` de {{W}}×{{H}} lógicos en lugar de la arena decorativa y no hay incrementos automáticos de puntaje.
- [ ] {{CRITERIO_CONTROLES}}; ninguna de esas teclas desplaza la página.
{{CRITERIOS_JUGABILIDAD}}
<!-- Uno por regla portada, verificable: puntos por acción, progresión de nivel, vidas, power-ups, condición de fin. El puntaje del HUD coincide. -->

- [ ] El canvas usa los colores neón del vault y no dibuja HUD, puntajes ni textos de fin o pausa.
- [ ] PAUSA congela el juego y muestra "EN PAUSA"; REANUDAR continúa sin saltos. Con pausa, las teclas no actúan.
- [ ] Al terminar la partida se abre el modal "FIN DEL JUEGO" con el puntaje final, una sola vez.
- [ ] "FIN" abre el modal con el puntaje actual y detiene el juego.
- [ ] En el modal se puede escribir el nombre (incluido el espacio) sin que el juego reaccione ni la página se desplace.
- [ ] Al guardar aparece `▸ PUNTUACIÓN GUARDADA_` y existe la fila en `scores` con `game_id = '{{ID}}'`.
- [ ] Tras guardar, `/salon` muestra la pestaña de {{TITLE}} con la marca (y cuenta en GLOBAL) y `/juegos/{{ID}}` la muestra en el top 10, con "Partidas" y "Mejor global" reales.
- [ ] `/salon` muestra GLOBAL más {{N_MAS_1}} pestañas de juegos.
- [ ] "JUGAR DE NUEVO" reinicia puntaje en 0, {{ESTADO_INICIAL}}.
- [ ] Al pulsar "SALIR" o navegar a otra ruta no queda ningún `requestAnimationFrame` ni listener activo; volver a entrar inicia una partida limpia.
- [ ] En desarrollo (Strict Mode) no se ve el juego duplicado ni la velocidad doble.
- [ ] A 375 px el canvas no provoca scroll horizontal y mantiene la proporción {{RATIO}}.
- [ ] `/juegos/asteroids/jugar` sigue funcionando igual y `/juegos/bloque-buster/jugar` sigue simulado.
- [ ] La consola no muestra errores de hidratación en `/games`, `/juegos/{{ID}}`, `/juegos/{{ID}}/jugar` ni `/salon`.
- [ ] Los criterios de specs previas que citan {{N}} tarjetas/juegos/pestañas quedan sustituidos por los nuevos recuentos.
- [ ] No quedan filas de prueba (`player_name like 'TEST\_%'`) en `scores`.

## Decisiones

- **Sí:** juego nuevo con id `{{ID}}` al final de `GAMES`. No altera la Home ni el orden de las tarjetas; los mocks no se tocan.
- **No:** reutilizar un mock existente{{MOCK_RELACIONADO}}. Conservaría el recuento, pero mezclaría puntajes simulados con reales.
- **Sí:** motor TypeScript en `lib/games/{{ID}}/` + componente React, con el patrón de SPEC 05 (ciclo de vida con `stop()`, callbacks al HUD, tipado).
- **No:** copiar el original a `public/` en un iframe. No se integra con puntaje, pausa ni el modal de guardado.
- [CONDICIONAL] **Sí:** registro de juegos jugables (`lib/games/registry.ts`). Evita una rama `if` por juego en `GamePlayer`.
- **Sí:** HUD de React y canvas limpio; paleta neón del vault.
- **No:** sonido, música, sprites ni imágenes del original. Amplían el alcance y requieren gestión de assets.
- **No:** controles táctiles; van en una spec aparte.
- **Sí:** solo una migración de datos (`insert` en `games`); el leaderboard de SPEC 06 ya es genérico.
- **Sí:** categoría `{{CAT}}` y color `{{COLOR}}`. {{JUSTIFICACION_CAT_COLOR}}
{{DECISIONES_EXTRA}}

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
| [CONDICIONAL] El refactor a registro cambia el comportamiento de Asteroids | Paso dedicado con verificación de Asteroids antes de añadir el juego nuevo.            |
{{RIESGOS_EXTRA}}

## Lo que **no** está en esta spec

- Controles táctiles y soporte móvil real.
- Sonido, música y assets gráficos.
- Cambios de esquema en Supabase, auth real, anti-trampas y rate limit.
- Modificar o eliminar juegos mock.
- Otros juegos jugables.
- Tests automatizados.

Cada punto, si llega, va en su propia spec.
