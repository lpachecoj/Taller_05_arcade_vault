"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { createAsteroidsEngine } from "@/lib/games/asteroids/engine";
import type { GameCallbacks, GameEngine, GameHandle } from "@/lib/games/types";

interface AsteroidsCanvasProps extends GameCallbacks {
  ref?: Ref<GameHandle>;
}

/**
 * Monta el motor de Asteroids en un <canvas> de 800×600 lógicos con tamaño CSS fluido (4:3).
 * El motor se crea en useEffect y se destruye en la limpieza (React Strict Mode monta dos veces
 * en desarrollo, por eso `stop()` es obligatorio).
 */
export function AsteroidsCanvas({
  ref,
  onScore,
  onLives,
  onLevel,
  onGameOver,
}: AsteroidsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);

  // Siempre se invocan los callbacks más recientes sin recrear el motor.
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
      setPaused: (paused: boolean) => engineRef.current?.setPaused(paused),
    }),
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = createAsteroidsEngine(canvas, {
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
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={800}
      height={600}
      role="img"
      aria-label="Juego Asteroids: pilota la nave con las flechas y dispara con la barra espaciadora"
      style={{
        display: "block",
        width: "100%",
        height: "auto",
        aspectRatio: "4 / 3",
      }}
    />
  );
}
