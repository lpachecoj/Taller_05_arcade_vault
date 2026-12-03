# Contrato de motor y patrón de integración

Referencia para redactar (y después implementar) specs de juegos jugables. Se basa en el código real de Asteroids (SPEC 05) y del leaderboard (SPEC 06):

- `lib/games/asteroids/engine.ts` — motor portado.
- `components/games/asteroids-canvas.tsx` — componente canvas.
- `components/game-player.tsx` — reproductor y HUD.
- `app/juegos/[id]/jugar/actions.ts` — Server Action `submitScore` (ya genérica por `game`).
- `supabase/migrations/*_games_y_scores.sql` y `*_submit_score_y_vistas.sql` — esquema del leaderboard.

## 1. Contrato común (`lib/games/types.ts`)

Generaliza `AsteroidsCallbacks` / `AsteroidsEngine` / `AsteroidsCanvasHandle`:

```ts
export interface GameCallbacks {
  onScore(score: number): void;
  onLives(lives: number): void; // juegos sin vidas: no se llama
  onLevel(level: number): void; // juegos sin nivel: no se llama
  onGameOver(finalScore: number): void; // una sola vez por partida
}

export interface GameEngine {
  start(): void; // inicia partida, bucle y listeners
  restart(): void; // estado inicial (0 puntos, vidas y nivel iniciales)
  setPaused(paused: boolean): void;
  stop(): void; // cancela rAF y quita listeners
}

export interface GameHandle {
  restart(): void;
  setPaused(paused: boolean): void;
}
```

## 2. Registro (`lib/games/registry.ts`)

```ts
// Sin "use client": solo lo importa GamePlayer, que ya es componente cliente.

export interface PlayableGame {
  Component: ComponentType<GameCallbacks & { ref?: Ref<GameHandle> }>;
  startLives: number;
  usesLives: boolean; // false → HUD "—"
  usesLevel: boolean; // false → HUD "—"
}

export const GAME_REGISTRY: Partial<Record<string, PlayableGame>> = {
  asteroids: {
    Component: AsteroidsCanvas,
    startLives: 3,
    usesLives: true,
    usesLevel: true,
  },
  // nuevo-juego: { Component: NuevoCanvas, ... },
};
```

### Refactor de `GamePlayer` (solo la primera vez)

Sustituciones en `components/game-player.tsx`, sin tocar el resto:

| Hoy                                           | Con registro                                                          |
| --------------------------------------------- | --------------------------------------------------------------------- |
| `const isAsteroids = game.id === "asteroids"` | `const playable = GAME_REGISTRY[game.id]` (`isPlayable = !!playable`) |
| `astLives`, `astLevel`, `LIVES`               | `realLives` (inicia en `playable.startLives`), `realLevel`            |
| `asteroidsRef: AsteroidsCanvasHandle`         | `gameRef: GameHandle`                                                 |
| `<AsteroidsCanvas …/>`                        | `<playable.Component ref={gameRef} …/>`                               |
| Vidas `"♥ ".repeat(lives)`                    | Si `!usesLives` → `—`; nivel igual con `usesLevel`                    |

Se mantienen: `setPaused(paused || over)` en un efecto, `refocusGame` (foco al `.crt` con `tabIndex={-1}`), `restart`, `save` con `submitScore({ game: game.id, score, name })`, el overlay "EN PAUSA" y el modal. El `setInterval` simulado solo corre si `!isPlayable`.

Para evitar renderizar un componente "creado durante el render", asignar `const GameComponent = playable?.Component` (referencia estable del módulo) antes del JSX.

## 3. Componente canvas (`components/games/<id>-canvas.tsx`)

Patrón de `asteroids-canvas.tsx`:

```tsx
"use client";
export function NuevoCanvas({
  ref,
  onScore,
  onLives,
  onLevel,
  onGameOver,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const callbacksRef = useRef<GameCallbacks>({
    onScore,
    onLives,
    onLevel,
    onGameOver,
  });
  useEffect(() => {
    callbacksRef.current = { onScore, onLives, onLevel, onGameOver };
  });

  useImperativeHandle(
    ref,
    () => ({
      restart: () => engineRef.current?.restart(),
      setPaused: (p: boolean) => engineRef.current?.setPaused(p),
    }),
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = createNuevoEngine(canvas, {
      onScore: (v) => callbacksRef.current.onScore(v),
      onLives: (v) => callbacksRef.current.onLives(v),
      onLevel: (v) => callbacksRef.current.onLevel(v),
      onGameOver: (v) => callbacksRef.current.onGameOver(v),
    });
    engineRef.current = engine;
    engine.start();
    return () => {
      engine.stop();
      engineRef.current = null;
    }; // Strict Mode
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      role="img"
      aria-label="…"
      style={{
        display: "block",
        width: "100%",
        height: "auto",
        aspectRatio: "W / H",
      }}
    />
  );
}
```

- `ref` como prop (React 19), no `forwardRef`.
- El motor se crea una sola vez; los callbacks se leen desde `callbacksRef` para no recrearlo.

## 4. Checklist de porte desde `game.js`

- [ ] Todo el estado dentro de `createXEngine(canvas, callbacks)`; nada en módulo salvo constantes y clases puras.
- [ ] Sin `document.getElementById`: se recibe el `canvas`; `ctx = canvas.getContext("2d")`.
- [ ] Clases tipadas por entidad; constantes con nombre (`MAX_DT = 0.05`, etc.) y valores del original.
- [ ] Entrada con `keys` (mantenidas) y `justPressed` (un frame) si el original las usa.
- [ ] `keydown`/`keyup` en `window`, añadidos en `start()` y quitados en `stop()`; también `blur` para soltar teclas si aplica.
- [ ] Ignorar eventos con `target.tagName` `INPUT`, `TEXTAREA` o `SELECT`, y mientras `state !== "playing"` o en pausa.
- [ ] `e.preventDefault()` solo para las teclas del juego (`e.code`) y solo con el juego activo.
- [ ] Bucle `requestAnimationFrame` con `dt = min((ts - lastTime) / 1000, MAX_DT)`; `lastTime = null` en `start`, `restart` y `setPaused`.
- [ ] `stop()` cancela el `rafId` y quita todos los listeners; tras `stop()` no se programa ningún frame.
- [ ] Notificar `onScore`/`onLives`/`onLevel` solo cuando el valor cambia (guardar el último enviado); emitir los valores iniciales en `start`/`restart`.
- [ ] `onGameOver` protegido con un flag (una vez por partida; se resetea en `restart`).
- [ ] Sin HUD, textos de puntaje, "GAME OVER", "PAUSED" ni pantallas de inicio dibujadas: si el original espera una tecla para empezar, la partida empieza directamente en `start()`.
- [ ] Paleta: `getComputedStyle(document.documentElement)` una vez, con respaldo (`--cyan #00f5ff`, `--magenta #ff006e`, `--yellow #f5ff00`, `--green #00ff88`), fondo oscuro (`#05050f`) y `shadowBlur` para el brillo.
- [ ] Sprites → formas vectoriales; sonidos eliminados (sin `new Audio`).
- [ ] `Math.random()` solo dentro del motor.
- [ ] `npx tsc --noEmit` sin errores.

## 5. Leaderboard (SPEC 06) — qué no hay que tocar

- `submit_score(p_game_id, p_player_name, p_score)` valida que el juego exista en `public.games`, normaliza el nombre (1–10, mayúsculas) y acota el puntaje a `0..9999999`. Si el juego puede superar ese tope, registrarlo como riesgo en la spec.
- Vistas `game_best_scores`, `game_ranking`, `global_ranking`, `game_stats`: genéricas por `game_id`.
- `lib/scores.ts`, `app/salon/page.tsx`, `components/hall-of-fame.tsx`, `app/juegos/[id]/page.tsx`, `components/library.tsx`: iteran `GAMES`, así que el juego nuevo aparece solo con estar en `GAMES` y en `public.games`.
- Única migración necesaria: `insert into public.games (id, title, cat, color) values (...)`, con `cat` y `color` dentro de los `CHECK` de la tabla.
