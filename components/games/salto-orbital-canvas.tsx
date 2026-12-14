"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { createSaltoOrbitalEngine } from "@/lib/games/salto-orbital/engine";
import {
  DEFAULT_SKIN,
  type GameCallbacks,
  type GameEngine,
  type GameHandle,
  type SkinId,
} from "@/lib/games/types";

interface SaltoOrbitalCanvasProps extends GameCallbacks {
  ref?: Ref<GameHandle>;
  skin?: SkinId;
}

/**
 * Monta el motor de SALTO ORBITAL en un <canvas> de 800×600 lógicos con tamaño CSS fluido (4:3).
 * El motor se crea en useEffect y se destruye en la limpieza (React Strict Mode monta dos veces
 * en desarrollo, por eso `stop()` es obligatorio).
 */
export function SaltoOrbitalCanvas({
  ref,
  onScore,
  onLives,
  onLevel,
  onGameOver,
  skin = DEFAULT_SKIN,
}: SaltoOrbitalCanvasProps) {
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

  // La skin se lee al crear el motor; los cambios posteriores van por setSkin (sin reiniciar).
  const skinRef = useRef<SkinId>(skin);
  useEffect(() => {
    skinRef.current = skin;
    engineRef.current?.setSkin?.(skin);
  }, [skin]);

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

    const engine = createSaltoOrbitalEngine(
      canvas,
      {
        onScore: (v) => callbacksRef.current.onScore(v),
        onLives: (v) => callbacksRef.current.onLives(v),
        onLevel: (v) => callbacksRef.current.onLevel(v),
        onGameOver: (v) => callbacksRef.current.onGameOver(v),
      },
      { skin: skinRef.current },
    );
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
      aria-label="Juego SALTO ORBITAL: salta entre cuatro órbitas con las flechas arriba y abajo para esquivar asteroides y recoger esquirlas de luz"
      style={{
        display: "block",
        width: "100%",
        height: "auto",
        aspectRatio: "4 / 3",
      }}
    />
  );
}
