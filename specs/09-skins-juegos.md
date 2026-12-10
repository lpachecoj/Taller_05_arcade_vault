# SPEC 09 — Skins neón, retro y clásico para los juegos jugables

> **Status:** Implementada
> **Depends on:** SPEC 08 (contrato `SkinId`, selector y persistencia ya implementados para `torre-neon`), SPEC 05 (motor de Asteroids), `specs/game-jam/frogger/01-frogger-core.md` (motor de Frogger)
> **Date:** 2026-12-10
> **Objective:** Completar las skins `neon`, `retro` y `clasico` en los juegos jugables que aún no las tienen (`asteroids` y `frogger`), reutilizando el contrato y el selector de SPEC 08, sin alterar jugabilidad ni puntaje.

## Por qué existe esta spec

Auditoría del 2026-12-10 (todos los juegos jugables del registro):

| Juego        | neón | retro | clásico |
| ------------ | ---- | ----- | ------- |
| `torre-neon` | ✅   | ✅    | ✅      |
| `asteroids`  | ❌   | ❌    | ❌      |
| `frogger`    | ❌   | ❌    | ❌      |

Motivos:

- `SkinId`, `SKIN_IDS`, `DEFAULT_SKIN` y `GameEngine.setSkin?` ya existen en `lib/games/types.ts` (SPEC 08). El contrato común **no** se redefine aquí.
- `asteroids`: `lib/games/asteroids/engine.ts` tiene una única `Palette` (`bg`, `ship`, `bullet`, `asteroid[]`, `powerUp`, `particle`, `flame`) leída con `readPalette()` una sola vez; la factoría no recibe opciones, no tiene `setSkin`, `AsteroidsCanvas` no acepta `skin` y el registro no declara `skins: true`. Los `shadowBlur` (8, 10, 6) están fijos en el dibujo.
- `frogger`: `lib/games/frogger/engine.ts` tiene una única `Palette` (19 claves) devuelta por `getPalette()` sin parámetro; la factoría no recibe opciones ni tiene `setSkin`. `FroggerCanvas` declara la prop `skin` pero no la usa, y el registro no declara `skins: true`.
- No hay specs de skins pendientes: SPEC 08 está `Implementada` y solo cubre `torre-neon`; `specs/skins/` no existe.

## Alcance

**Dentro:**

- Tres paletas completas para `asteroids` y para `frogger`.
- Opción `skin` en las factorías de ambos motores, `setSkin` en caliente y paso de la prop `skin` en sus componentes canvas.
- `skins: true` en el registro para ambos (el selector de `components/game-player.tsx` ya es genérico y se reutiliza sin cambios de diseño).

**Fuera de alcance:**

- Supabase, leaderboard y puntaje (las skins no los afectan).
- Juegos mock de `GAMES`.
- Sonido, sprites e imágenes: solo colores y trazos en Canvas 2D.
- Cambios de jugabilidad, HUD, maquetación del canvas o leyenda de controles. En Frogger el canvas sigue centrado a alto completo dentro del marco 4:3.
- Rediseño del selector (ya diseñado en SPEC 08 con `/frontend-design`; no se toca).

## Modelo de datos

Contrato (ya en `lib/games/types.ts`, sin cambios): `SkinId = "neon" | "retro" | "clasico"`, `SKIN_IDS`, `DEFAULT_SKIN` y `GameEngine.setSkin?(skin)`. `GameCallbacks`, `GameEngine` y `GameHandle` no se modifican.

Llegada al motor (igual que `torre-neon`):

- Factoría: `createAsteroidsEngine(canvas, callbacks, options?: { skin?: SkinId })` y `createFroggerEngine(canvas, callbacks, options?: { skin?: SkinId })`. `skin` ausente equivale a `"neon"`.
- Cambio en caliente: la paleta pasa a variable mutable y el motor devuelve `setSkin(skin)`, que la reasigna y llama a `draw()` (también en pausa o tras el fin de partida) sin tocar el estado de juego ni los callbacks. `AsteroidsEngine` (interfaz local del motor) añade `setSkin(skin: SkinId): void`.
- Componente: `skin?: SkinId` (por defecto `DEFAULT_SKIN`), guardada en una ref que lee el efecto de montaje (dependencias `[]`) y un efecto aparte que llama a `engineRef.current?.setSkin?.(skin)`.

`readPalette()` (Asteroids) y `getPalette()` (Frogger) pasan a `getPalette(skin: SkinId)`. `neon` conserva la lectura de tokens (`--cyan`, `--magenta`, `--yellow`, `--green`) con `readToken` y respaldo hex; `retro` y `clasico` son constantes literales sin lectura del DOM.

### Asteroids

`Palette` actual más la clave `glow` (número): base del `shadowBlur`. El dibujo usa `glow` en balas, asteroides y llama; `glow + 2` en nave y contorno del power-up; `max(0, glow - 2)` en el texto "3x". Con `glow = 8` (neón) se reproducen exactamente los valores actuales (8, 10, 6).

| Clave Palette | neon                               | retro     | clasico   |
| ------------- | ---------------------------------- | --------- | --------- |
| `bg`          | `#05050f`                          | `#0a0f0a` | `#060606` |
| `ship`        | token `--cyan` (resp. `#00f5ff`)   | `#33ff33` | `#ffffff` |
| `bullet`      | token `--yellow` (resp. `#f5ff00`) | `#f2f2f2` | `#ffffff` |
| `asteroid[0]` | `--magenta` / `#ff006e` (sin uso)  | `#4dc3ff` | `#858585` |
| `asteroid[1]` | `--green` / `#00ff88`              | `#ff4d4d` | `#bdbdbd` |
| `asteroid[2]` | `--yellow` / `#f5ff00`             | `#ffb000` | `#9e9e9e` |
| `asteroid[3]` | `--magenta` / `#ff006e`            | `#4dc3ff` | `#858585` |
| `powerUp`     | `--cyan` / `#00f5ff`               | `#c77dff` | `#e0e0e0` |
| `particle`    | `--yellow` / `#f5ff00`             | `#ffb000` | `#bdbdbd` |
| `flame`       | `--yellow` / `#f5ff00`             | `#ff9a1f` | `#dcdcdc` |
| `glow`        | `8`                                | `0`       | `0`       |

Distinción: nave (triángulo con muesca), balas (punto), asteroides (polígonos irregulares, tamaño distinto por radio) y power-up (rombo con "3x") se distinguen por forma y tamaño en las tres skins; el color es una ayuda adicional. En `retro` cada tamaño de asteroide tiene color propio.

### Frogger

`Palette` actual (19 claves, ya incluye `glow`). Hex de las tres skins:

| Clave Palette  | neon                               | retro                       | clasico                     |
| -------------- | ---------------------------------- | --------------------------- | --------------------------- |
| `safe`         | `#0b3a1c`                          | `#0f2a0f`                   | `#121212`                   |
| `river`        | `#06203d`                          | `#0b1a4a`                   | `#161a1e`                   |
| `road`         | `#08080f`                          | `#0c0f0c`                   | `#060606`                   |
| `wall`         | `#05180d`                          | `#050a05`                   | `#0c0c0c`                   |
| `mouth`        | `#1f7a3a`                          | `#2a8a2a`                   | `#636363`                   |
| `mouthBorder`  | token `--yellow` (resp. `#f5ff00`) | `#ffb000`                   | `#e0e0e0`                   |
| `roadLine`     | `rgba(255, 255, 255, 0.16)`        | `rgba(242, 242, 242, 0.20)` | `rgba(255, 255, 255, 0.18)` |
| `logBody`      | `#a8692c`                          | `#a05f22`                   | `#8a8a8a`                   |
| `logLine`      | `#4d2c0f`                          | `#5a3410`                   | `#4a4a4a`                   |
| `turtle`       | `#1c8a4a`                          | `#168070`                   | `#787878`                   |
| `turtleDetail` | `#0d5a2c`                          | `#0b4d42`                   | `#3a3a3a`                   |
| `truckTrailer` | `#8a8f9c`                          | `#a0a0a0`                   | `#707070`                   |
| `vehicles[0]`  | `--magenta` / `#ff006e`            | `#ff4d4d`                   | `#cfcfcf`                   |
| `vehicles[1]`  | `--yellow` / `#f5ff00`             | `#ffb000`                   | `#a8a8a8`                   |
| `vehicles[2]`  | `--cyan` / `#00f5ff`               | `#4dc3ff`                   | `#8a8a8a`                   |
| `frog`         | `--green` / `#00ff88`              | `#33ff33`                   | `#ffffff`                   |
| `frogEye`      | `#ffffff`                          | `#f2f2f2`                   | `#4a4a4a`                   |
| `timeOk`       | `--green` / `#00ff88`              | `#33ff33`                   | `#8a8a8a`                   |
| `timeWarn`     | `--yellow` / `#f5ff00`             | `#ffb000`                   | `#bdbdbd`                   |
| `timeLow`      | `--magenta` / `#ff006e`            | `#ff4d4d`                   | `#ffffff`                   |
| `glow`         | `8`                                | `0`                         | `0`                         |

Notas:

- Único cambio sobre la paleta neón actual: `logBody` pasa de `#7a4a1e` (contraste 2,2:1 sobre el río) a `#a8692c` (3,7:1) para cumplir el mínimo de 3:1.
- Distinción: carretera y río se separan por el color de fondo (en `clasico`, por una diferencia de gris y el patrón de troncos/tortugas); coches y camiones por forma y ruedas; la rana tiene silueta y ojos propios. En `clasico` la barra de tiempo se aclara al agotarse (gris medio → gris claro → blanco).
- Los trazos `#000000` de ruedas y pupilas son fijos en las tres skins (no son claves de la paleta).

## Plan de implementación

1. `lib/games/asteroids/engine.ts`: `Palette` + `glow`; `readPalette()` → `getPalette(skin)` con tablas `retro` y `clasico`; `pal` mutable; opción `skin`; `setSkin` (reasigna y redibuja); `glow` en el dibujo de balas, asteroides, power-up, nave y llama; `AsteroidsEngine.setSkin`.
2. `components/games/asteroids-canvas.tsx`: prop `skin`, `skinRef`, efecto con `setSkin` y opción en la factoría.
3. `lib/games/frogger/engine.ts`: `getPalette(skin)` con tablas `retro` y `clasico`; `palette` mutable; opción `skin`; `setSkin` (reasigna y redibuja).
4. `components/games/frogger-canvas.tsx`: usar la prop `skin` (ref + efecto + opción) sin tocar la maquetación.
5. `lib/games/registry.ts`: `skins: true` en `asteroids` y `frogger`.
6. Verificar con `npx tsc --noEmit`, `npm run lint`, `npm run build`, contraste WCAG y Playwright.

## Criterios de aceptación

- [x] 1. `SkinId` existe en `lib/games/types.ts` con exactamente `"neon" | "retro" | "clasico"` (ya cumplido por SPEC 08).
- [x] 2. `asteroids` con skin `neon` dibuja con los valores de la tabla y es la skin por defecto.
- [x] 3. `asteroids` con skin `retro` dibuja con los valores de la tabla.
- [x] 4. `asteroids` con skin `clasico` dibuja con los valores de la tabla.
- [x] 5. `frogger` con skin `neon` dibuja con los valores de la tabla y es la skin por defecto.
- [x] 6. `frogger` con skin `retro` dibuja con los valores de la tabla.
- [x] 7. `frogger` con skin `clasico` dibuja con los valores de la tabla.
- [x] 8. Ninguna paleta tiene claves vacías ni marcadores `TODO`; todas definen todas las claves de su `Palette`.
- [x] 9. Contraste: cada color de entidad jugable tiene ratio ≥ 3:1 contra el fondo sobre el que se dibuja (Asteroids: contra `bg`; Frogger: vehículos y remolque contra `road`, troncos y tortugas contra `river`, rana contra `safe`, `road`, `river`, `logBody`, `turtle` y `mouth`, bocas y barra de tiempo contra `wall`), comprobado con cálculo WCAG.
- [x] 10. El selector aparece en `/juegos/asteroids/jugar` y `/juegos/frogger/jugar`, y no en juegos mock.
- [x] 11. Al elegir una skin se guarda en `localStorage["av_skin_<game-id>"]` y se restaura al recargar.
- [x] 12. Sin valor guardado o con valor inválido se usa `neon`.
- [x] 13. Cambiar de skin durante la partida no la reinicia, no cambia puntaje, vidas ni nivel y no llama a `onGameOver`; en pausa el canvas se redibuja con la nueva skin.
- [x] 14. Cambiar de skin no llama a `onScore`, `onLives` ni `onLevel` adicionales ni afecta al guardado en Supabase.
- [x] 15. `GameCallbacks`, `GameEngine` y `GameHandle` siguen sin cambios y `TorreNeonCanvas` compila sin modificaciones.
- [x] 16. La maquetación del canvas de Frogger (centrado, alto completo en el marco 4:3) no cambia.
- [x] 17. `npx tsc --noEmit`, `npm run lint` y `npm run build` pasan sin errores, y la consola del navegador no muestra errores de la aplicación (en la verificación solo aparecieron reintentos del WebSocket de HMR del servidor de desarrollo, ajenos al código).

## Decisiones

- **Reutilizar el contrato de SPEC 08:** no se añaden tipos ni se cambia el selector; basta `skins: true` en el registro.
- **`glow` en la paleta** en vez de condicionales por skin en el dibujo, como en `torre-neon`.
- **Cambio en caliente** con `setSkin` en vez de recrear el motor, para no perder la partida.
- **Una clave `av_skin_<game-id>` por juego.**
- **Neón de Frogger:** se sube el contraste del tronco (`#a8692c`) porque la regla de 3:1 prevalece sobre conservar el valor original recién implementado.
- **Regla:** todo juego jugable nuevo debe traer sus 3 skins (`neon`, `retro`, `clasico`) con paleta completa, `setSkin` en caliente, `skins: true` en el registro y selección por `av_skin_<game-id>`.
- Los colores de `retro` y `clasico` son originales y no imitan la identidad visual de consolas ni juegos comerciales.

## Riesgos

- **Partículas de Asteroids:** las que ya existen al cambiar de skin conservan el color con el que nacieron (`color` propio) hasta desaparecer; es efímero y solo estético.
- **Clásico en grises:** la distinción depende de la forma y de la zona del mapa; el color es una ayuda adicional.
- **Hidratación:** el selector ya lee `localStorage` tras montar (SPEC 08); puede verse un breve parpadeo de `neon`.
- **Frogger `retro`:** rana (`#33ff33`) y tortuga (`#168070`) comparten familia verde; se separan por brillo (rana más clara) y silueta.

## Lo que **no** está en esta spec

- Skins de juegos mock o de futuros juegos (spec propia por juego, siguiendo la regla de Decisiones).
- Cambios en Supabase, leaderboard o puntaje.
- Sonido, sprites e imágenes.
- Cambios en el diseño del selector o en la maquetación de los canvas.
- Skin global compartida entre juegos.
