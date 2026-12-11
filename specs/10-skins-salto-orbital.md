# SPEC 10 — Skins neón, retro y clásico para SALTO ORBITAL

> **Status:** Implementada
> **Depends on:** SPEC 08 (contrato `SkinId`, selector y persistencia), SPEC 09 (patrón de `getPalette(skin)` y `setSkin` en caliente), `specs/game-jam/salto-orbital/01-anillos-concentricos.md` (motor del juego)
> **Date:** 2026-12-10
> **Objective:** Dotar a `salto-orbital` de las skins `neon`, `retro` y `clasico`, reutilizando el contrato y el selector ya existentes, sin alterar jugabilidad ni puntaje.

## Por qué existe esta spec

Auditoría del 2026-12-10 (solo `salto-orbital`):

| Juego           | neón | retro | clásico |
| --------------- | ---- | ----- | ------- |
| `salto-orbital` | ❌   | ❌    | ❌      |

Motivos:

- `SkinId`, `SKIN_IDS`, `DEFAULT_SKIN` y `GameEngine.setSkin?` ya existen en `lib/games/types.ts`. No se redefinen aquí.
- `lib/games/salto-orbital/engine.ts` tiene una única `Palette` (7 claves) devuelta por `getPalette()` sin parámetro; la factoría no recibe opciones ni tiene `setSkin`. Además, el relleno del asteroide (`rgba(255, 0, 110, 0.18)`) y los `shadowBlur` (24, 12, 10, 4) están fijos en el dibujo.
- `SaltoOrbitalCanvas` declara la prop `skin` pero no la usa, y el registro no declara `skins: true`.
- No hay specs de skins pendientes que cubran este juego (SPEC 08 y 09 cubren otros juegos).

## Alcance

**Dentro:**

- Tres paletas completas para `salto-orbital`.
- Opción `skin` en la factoría del motor, `setSkin` en caliente y paso de la prop `skin` en el componente canvas.
- `skins: true` en el registro (el selector de `components/game-player.tsx` es genérico y se reutiliza sin cambios).

**Fuera de alcance:**

- Los demás juegos jugables y los mock de `GAMES`.
- Supabase, leaderboard y puntaje (las skins no los afectan).
- Sonido, sprites e imágenes: solo colores y trazos en Canvas 2D.
- Cambios de jugabilidad, HUD o maquetación del canvas.
- Rediseño del selector (ya diseñado en SPEC 08; no se toca).

## Modelo de datos

Contrato (ya en `lib/games/types.ts`, sin cambios): `SkinId`, `SKIN_IDS`, `DEFAULT_SKIN`, `GameEngine.setSkin?(skin)`. `GameCallbacks`, `GameEngine` y `GameHandle` no se modifican.

Llegada al motor:

- Factoría: `createSaltoOrbitalEngine(canvas, callbacks, options?: { skin?: SkinId })`; `skin` ausente equivale a `"neon"`.
- Cambio en caliente: la paleta pasa a variable mutable y el motor devuelve `setSkin(skin)`, que la reasigna y llama a `draw()` (también en pausa o tras el fin de partida) sin tocar el estado de juego ni los callbacks.
- Componente: `skin?: SkinId` (por defecto `DEFAULT_SKIN`), guardada en una ref que lee el efecto de montaje (dependencias `[]`) y un efecto aparte que llama a `engineRef.current?.setSkin?.(skin)`.

`getPalette()` pasa a `getPalette(skin: SkinId)`. `neon` conserva la lectura de tokens con `readToken` y respaldo hex; `retro` y `clasico` son constantes literales. Se añaden dos claves a `Palette`: `rockFill` (relleno del asteroide sólido, antes fijo) y `glow` (base del `shadowBlur`; con `glow = 1` el neón reproduce los valores actuales: estrella 24, esquirla y destello 12, asteroide 10/4, sonda 10; el dibujo usa `glow` como factor multiplicador, y `0` desactiva el brillo).

### Paletas

| Clave Palette | neon                                | retro                       | clasico                     |
| ------------- | ----------------------------------- | --------------------------- | --------------------------- |
| `bg`          | `#05050f`                           | `#0a0f0a`                   | `#060606`                   |
| `ring`        | `rgba(230, 233, 255, 0.22)`         | `rgba(242, 242, 242, 0.22)` | `rgba(255, 255, 255, 0.20)` |
| `star`        | token `--yellow` (resp. `#f5ff00`)  | `#ffb000`                   | `#dcdcdc`                   |
| `ship`        | token `--cyan` (resp. `#00f5ff`)    | `#33ff33`                   | `#ffffff`                   |
| `rock`        | token `--magenta` (resp. `#ff006e`) | `#ff4d4d`                   | `#9e9e9e`                   |
| `rockFill`    | `rgba(255, 0, 110, 0.18)`           | `rgba(255, 77, 77, 0.18)`   | `rgba(158, 158, 158, 0.16)` |
| `shard`       | token `--yellow` (resp. `#f5ff00`)  | `#4dc3ff`                   | `#e0e0e0`                   |
| `flash`       | token `--green` (resp. `#00ff88`)   | `#f2f2f2`                   | `#bdbdbd`                   |
| `glow`        | `1`                                 | `0`                         | `0`                         |

Distinción: sonda (flecha tangente), asteroide (polígono irregular que gira, con parpadeo punteado al nacer), esquirla (rombo pulsante) y estrella central (círculo relleno grande) se distinguen por forma y tamaño en las tres skins; el color es una ayuda adicional. Los anillos son el carril, no una entidad jugable.

## Plan de implementación

1. `lib/games/salto-orbital/engine.ts`: `Palette` + `rockFill` y `glow`; `getPalette(skin)` con tablas; `palette` mutable; opción `skin`; `setSkin` (reasigna y redibuja); `glow` y `rockFill` en el dibujo.
2. `components/games/salto-orbital-canvas.tsx`: prop `skin`, `skinRef`, efecto con `setSkin` y opción en la factoría.
3. `lib/games/registry.ts`: `skins: true` en `salto-orbital`.
4. Verificar con `npx tsc --noEmit`, `npm run lint`, `npm run build`, contraste WCAG y Playwright.

## Criterios de aceptación

- [x] 1. `SkinId` existe en `lib/games/types.ts` con exactamente `"neon" | "retro" | "clasico"`.
- [x] 2. `salto-orbital` con skin `neon` dibuja con los valores de la tabla y es la skin por defecto.
- [x] 3. `salto-orbital` con skin `retro` dibuja con los valores de la tabla.
- [x] 4. `salto-orbital` con skin `clasico` dibuja con los valores de la tabla.
- [x] 5. Ninguna paleta tiene claves vacías ni marcadores `TODO`; todas definen todas las claves de `Palette`.
- [x] 6. Contraste: `star`, `ship`, `rock`, `shard` y `flash` tienen ratio ≥ 3:1 contra `bg` en las tres skins (cálculo WCAG).
- [x] 7. El selector aparece en `/juegos/salto-orbital/jugar`.
- [x] 8. Al elegir una skin se guarda en `localStorage["av_skin_salto-orbital"]` y se restaura al recargar.
- [x] 9. Sin valor guardado o con valor inválido se usa `neon`.
- [x] 10. Cambiar de skin durante la partida no la reinicia, no cambia puntaje, vidas ni nivel y no llama a `onGameOver`; en pausa el canvas se redibuja con la nueva skin.
- [x] 11. `GameCallbacks`, `GameEngine` y `GameHandle` siguen sin cambios.
- [x] 12. `npx tsc --noEmit`, `npm run lint` y `npm run build` pasan sin errores y la consola del navegador no muestra errores de la aplicación.

## Decisiones

- **Reutilizar el contrato de SPEC 08/09:** no se añaden tipos ni se cambia el selector; basta `skins: true`.
- **`glow` y `rockFill` en la paleta** en vez de condicionales por skin en el dibujo.
- **Cambio en caliente** con `setSkin` en vez de recrear el motor, para no perder la partida.
- **Una clave `av_skin_<game-id>` por juego.**
- **Regla:** todo juego jugable nuevo debe traer sus 3 skins (`neon`, `retro`, `clasico`) con paleta completa, `setSkin` en caliente, `skins: true` en el registro y selección por `av_skin_<game-id>`.
- Los colores de `retro` y `clasico` son originales y no imitan la identidad visual de consolas ni juegos comerciales.

## Riesgos

- **Partículas:** las que existen al cambiar de skin conservan el color con el que nacieron hasta desaparecer; es efímero y solo estético.
- **Clásico en grises:** la distinción depende de la forma; el color es una ayuda adicional.
- **Hidratación:** el selector lee `localStorage` tras montar; puede verse un breve parpadeo de `neon`.

## Lo que **no** está en esta spec

- Skins de otros juegos o de juegos mock.
- Cambios en Supabase, leaderboard o puntaje.
- Sonido, sprites e imágenes.
- Cambios en el diseño del selector o en la maquetación del canvas.
- Skin global compartida entre juegos.
