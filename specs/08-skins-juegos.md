# SPEC 08 — Skins neón, retro y clásico para los juegos jugables

> **Status:** Implementada
> **Depends on:** SPEC 05 (patrón de motor y canvas), SPEC 07 (TORRE NEÓN, registro de juegos jugables, `GamePlayer`)
> **Date:** 2026-12-09
> **Objective:** Introducir el contrato común de skins (`SkinId`) y dotar a `torre-neon` de las skins `neon`, `retro` y `clasico`, seleccionables desde el reproductor y persistidas por juego, sin alterar la jugabilidad ni el puntaje.

## Por qué existe esta spec

Auditoría del 2026-12-09 (alcance pedido: solo `torre-neon`):

| Juego        | neón | retro | clásico |
| ------------ | ---- | ----- | ------- |
| `torre-neon` | ❌   | ❌    | ❌      |

Motivos:

- `lib/games/types.ts` no define `SkinId` ni equivalente.
- `lib/games/torre-neon/engine.ts` tiene una única `Palette` (`bg`, `grid`, `well`, `preview`, `piece[]`) devuelta por `readPalette()`, que lee los tokens del vault. Solo existe de facto la skin neón, sin id, y el motor la lee una vez en la factoría sin recibir ninguna opción.
- `createTorreNeonEngine(canvas, callbacks)` y `TorreNeonCanvas` no aceptan skin.
- No hay specs previas en `specs/skins/`.

`asteroids` queda fuera de esta auditoría por el alcance pedido; el contrato común de esta spec está pensado para que se auditen y añadan después con una spec propia (regla en Decisiones).

## Alcance

**Dentro:**

- Contrato común `SkinId` y su llegada al motor como opción de la factoría.
- Tres paletas completas para `torre-neon` (`neon`, `retro`, `clasico`).
- Selector de skin en `components/game-player.tsx` para juegos que declaren skins, con persistencia en `localStorage`.
- Cambio de skin en caliente sin reiniciar la partida.

**Fuera de alcance:**

- Supabase, leaderboard y puntaje (las skins no los afectan).
- Juegos mock de `GAMES`.
- `asteroids` (spec propia posterior).
- Sonido, sprites e imágenes: solo colores y trazos en Canvas 2D.
- Cambios de jugabilidad, HUD o leyenda de controles.

## Modelo de datos

Contrato común (a añadir en `lib/games/types.ts`; no se redefinen `GameCallbacks`, `GameEngine` ni `GameHandle` existentes en ese archivo):

```ts
export type SkinId = "neon" | "retro" | "clasico";
export const SKIN_IDS: readonly SkinId[] = ["neon", "retro", "clasico"];
export const DEFAULT_SKIN: SkinId = "neon";
```

Llegada al motor, sin romper contratos:

- Factoría: `createTorreNeonEngine(canvas, callbacks, options?: { skin?: SkinId })`. `skin` ausente equivale a `"neon"`.
- Componente: `TorreNeonCanvas` recibe la prop `skin?: SkinId`.
- Cambio en caliente: el motor mantiene `pal` como variable mutable y el componente lo actualiza con un setter adicional del objeto devuelto por la factoría (`setSkin(skin: SkinId)`), expuesto vía una extensión opcional de `GameEngine` (`setSkin?(skin: SkinId): void`; `GameHandle` no cambia: la skin llega al canvas como prop). Al ser opcional, Asteroids y los demás no cambian. Si se prefiere, alternativa: recrear el motor, pero eso reiniciaría la partida y se descarta (ver Criterios).

`Palette` de `torre-neon` (misma forma, más una clave): `bg`, `grid`, `well`, `preview`, `piece[1..8]` (índice 0 = `""`) y la nueva `glow` (número, `shadowBlur` de celdas y marcos; el motor hoy usa 10 en celdas y 12 en marcos, que se sustituyen por `glow` y `glow + 2`).

Paletas (hex concretos; las tres con fondo oscuro):

| Clave Palette | neon                                | retro                     | clasico                     |
| ------------- | ----------------------------------- | ------------------------- | --------------------------- |
| `bg`          | `#05050f`                           | `#0a0f0a`                 | `#060606`                   |
| `grid`        | `rgba(0, 245, 255, 0.07)`           | `rgba(51, 255, 51, 0.08)` | `rgba(255, 255, 255, 0.06)` |
| `well`        | token `--cyan` (resp. `#00f5ff`)    | `#33ff33`                 | `#e0e0e0`                   |
| `preview`     | token `--magenta` (resp. `#ff006e`) | `#ffb000`                 | `#9e9e9e`                   |
| `piece[1]` I  | `--cyan` / `#00f5ff`                | `#4dc3ff`                 | `#ffffff`                   |
| `piece[2]` O  | `--yellow` / `#f5ff00`              | `#ffe14d`                 | `#dcdcdc`                   |
| `piece[3]` T  | `--magenta` / `#ff006e`             | `#c77dff`                 | `#bdbdbd`                   |
| `piece[4]` S  | `--green` / `#00ff88`               | `#33ff33`                 | `#9e9e9e`                   |
| `piece[5]` Z  | `--magenta` / `#ff006e`             | `#ff4d4d`                 | `#858585`                   |
| `piece[6]` J  | `--cyan` / `#00f5ff`                | `#3d7bff`                 | `#707070`                   |
| `piece[7]` L  | `--yellow` / `#f5ff00`              | `#ff9a1f`                 | `#ececec`                   |
| `piece[8]` N  | `--ink` / `#e6e9ff`                 | `#f2f2f2`                 | `#ffffff`                   |
| `glow`        | `10`                                | `0`                       | `0`                         |

Notas de diseño:

- `neon` conserva exactamente la paleta actual (incluido el reparto de colores repetidos por tipo, hoy por diseño); sus valores siguen viniendo de los tokens con respaldo hex.
- `retro`: ocho colores saturados distintos, sin brillo (`glow 0`), estilo 8 bits/fósforo; cada tipo tiene color propio.
- `clasico`: escala de grises sobre casi negro, sin brillo, estilo vectorial. Los tipos se distinguen por la forma de la pieza (como en `neon`) y los grises escalonados son una ayuda adicional, no el único canal.
- El brillo superior de cada celda (`rgba(255,255,255,0.18)`) se mantiene en las tres.

Sustitución de `readPalette()`: pasa a `getPalette(skin: SkinId): Palette`. Para `neon` conserva la lectura de tokens con `readToken`; `retro` y `clasico` son constantes literales del motor, sin lectura del DOM.

## Plan de implementación

1. `lib/games/types.ts`: añadir `SkinId`, `SKIN_IDS`, `DEFAULT_SKIN` y el `setSkin?` opcional.
2. `lib/games/torre-neon/engine.ts`: sustituir `readPalette()` por `getPalette(skin)`, tablas de `retro` y `clasico`, `pal` mutable, opción `skin` en la factoría y `setSkin` que reasigna `pal` y redibuja (`draw()`) también en pausa o fin de partida; usar `pal.glow` en `drawCell` y `strokeFrame`.
3. `components/games/torre-neon-canvas.tsx`: prop `skin`, pasarla a la factoría y llamar a `setSkin` en un efecto cuando cambie, sin recrear el motor (el efecto de montaje sigue con dependencias `[]`).
4. `lib/games/registry.ts`: campo opcional `skins?: boolean` (o lista de `SkinId`) en `PlayableGame`; `torre-neon` lo declara.
5. `components/game-player.tsx`: estado `skin` leído de `localStorage["av_skin_<game-id>"]` tras el montaje (evitar desajuste de hidratación), validado contra `SKIN_IDS`, guardado al cambiar; selector visible solo si el juego declara skins. El diseño visual del selector se hace con `/frontend-design` al implementar.
6. Verificar con `npx tsc --noEmit` y `npm run lint`, y comprobación manual en el navegador.

## Criterios de aceptación

Todos booleanos y verificables:

- [x] 1. `SkinId` existe en `lib/games/types.ts` con exactamente `"neon" | "retro" | "clasico"`.
- [x] 2. `torre-neon` con skin `neon` dibuja con los valores de la tabla y es la skin por defecto.
- [x] 3. `torre-neon` con skin `retro` dibuja con los valores de la tabla.
- [x] 4. `torre-neon` con skin `clasico` dibuja con los valores de la tabla.
- [x] 5. Ninguna paleta tiene claves vacías (salvo `piece[0]`) ni marcadores `TODO`; las tres definen `bg`, `grid`, `well`, `preview`, `piece[1..8]` y `glow`.
- [x] 6. Contraste: cada color de `piece[1..8]`, `well` y `preview` tiene ratio ≥ 3:1 contra el `bg` de su skin (comprobado con un cálculo WCAG de luminancia relativa).
- [x] 7. En cada skin, las 8 piezas se distinguen por su forma y la pieza fantasma (alfa 0.2) sigue siendo visible sobre el fondo.
- [x] 8. El selector aparece en `/juegos/torre-neon/jugar` y no aparece en juegos mock ni en `asteroids`.
- [x] 9. Al elegir una skin se guarda en `localStorage["av_skin_torre-neon"]`; al recargar la página se restaura.
- [x] 10. Sin valor guardado, o con un valor inválido (p. ej. `"x"`), se usa `neon`.
- [x] 11. Cambiar de skin durante la partida no reinicia el tablero, no cambia puntaje ni nivel y no llama a `onGameOver`; en pausa o tras el fin el canvas se redibuja con la nueva skin.
- [x] 12. Cambiar de skin no llama a `onScore` ni `onLevel` adicionales ni afecta al guardado en Supabase.
- [x] 13. `GameCallbacks`, `GameEngine` y `GameHandle` siguen siendo compatibles: `AsteroidsCanvas` compila sin cambios.
- [x] 14. `npx tsc --noEmit` y `npm run lint` pasan sin errores.

## Decisiones

- **`neon` por defecto y retrocompatible:** sin opción, el motor se comporta como hoy.
- **Una clave `av_skin_<game-id>` por juego:** cada juego recuerda su skin de forma independiente.
- **`glow` en la paleta** en vez de condicionales por skin en el dibujo, para mantener el motor simple.
- **Cambio en caliente** mediante `setSkin` opcional en vez de recrear el motor, para no perder la partida.
- **Regla:** todo juego jugable nuevo debe traer sus 3 skins (`neon`, `retro`, `clasico`) con paleta completa y selección por `av_skin_<game-id>`; `/nuevo-juego` y `skin-designer` deben exigirlo.
- Los colores de `retro` y `clasico` son originales y no imitan la identidad visual de consolas ni juegos comerciales.

## Riesgos

- **Hidratación:** leer `localStorage` en el render causaría desajuste; se lee en un efecto tras montar (breve parpadeo de `neon` posible).
- **Extender `GameEngine`/`GameHandle`** con `setSkin?` toca un contrato compartido; al ser opcional no rompe a Asteroids, pero hay que mantenerlo opcional.
- **Clásico en grises:** los tipos se apoyan en la forma; si se quisiera distinción por color, habría que ampliar la paleta.
- **Valores sin verificar en pantalla:** los contrastes se calcularon con las luminancias estimadas; deben comprobarse al implementar (criterio 6).

## Lo que **no** está en esta spec

- Skins de `asteroids` y de futuros juegos (spec propia por juego, siguiendo la regla de Decisiones).
- Skins para juegos mock.
- Cambios en Supabase, leaderboard o puntaje.
- Sonido, sprites e imágenes.
- Diseño visual del selector (se resuelve con `/frontend-design`).
- Skin global compartida entre juegos.
