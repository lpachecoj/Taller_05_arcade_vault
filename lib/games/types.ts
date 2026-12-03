/**
 * Contrato común de los juegos jugables (motor ↔ componente canvas ↔ GamePlayer).
 * Generaliza los tipos que introdujo Asteroids en SPEC 05.
 */

export interface GameCallbacks {
  onScore(score: number): void;
  /** Juegos sin vidas: no se llama. */
  onLives(lives: number): void;
  /** Juegos sin nivel: no se llama. */
  onLevel(level: number): void;
  /** Se llama una sola vez por partida. */
  onGameOver(finalScore: number): void;
}

export interface GameEngine {
  /** Inicia la partida, el bucle y los listeners. */
  start(): void;
  /** Vuelve al estado inicial (0 puntos, vidas y nivel iniciales). */
  restart(): void;
  setPaused(paused: boolean): void;
  /** Cancela requestAnimationFrame y quita los listeners. */
  stop(): void;
}

/** Lo que el componente canvas expone a GamePlayer mediante `ref`. */
export interface GameHandle {
  restart(): void;
  setPaused(paused: boolean): void;
}
