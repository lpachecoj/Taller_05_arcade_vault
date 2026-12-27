"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { createFuriaVialEngine } from "@/lib/games/furia-vial/engine";
import {
  DEFAULT_SKIN,
  type GameCallbacks,
  type GameEngine,
  type GameHandle,
  type SkinId,
} from "@/lib/games/types";

interface FuriaVialCanvasProps extends GameCallbacks {
  ref?: Ref<GameHandle>;
  skin?: SkinId;
}

/**
 * Monta el motor de FURIA VIAL en un <canvas> de 480×640 lógicos con tamaño CSS fluido (3:4).
 * El motor se crea en useEffect y se destruye en la limpieza (React Strict Mode monta dos veces
 * en desarrollo, por eso `stop()` es obligatorio).
 */
export function FuriaVialCanvas({
  ref,
  onScore,
  onLives,
  onLevel,
  onGameOver,
  skin = DEFAULT_SKIN,
}: FuriaVialCanvasProps) {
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

    const engine = createFuriaVialEngine(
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

  // El marco del reproductor (.crt-screen) es 4:3 y recorta lo que sobresale; la pista es 3:4
  // (más alta), así que se ajusta al alto del marco y se centra con franjas laterales.
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <canvas
        ref={canvasRef}
        width={480}
        height={640}
        role="img"
        aria-label="Juego FURIA VIAL: pilota una moto por una autopista de cuatro carriles con las flechas, adelanta rivales, esquiva obstáculos y golpea con el bate con la barra espaciadora"
        style={{
          display: "block",
          height: "100%",
          width: "auto",
          maxWidth: "100%",
          aspectRatio: "3 / 4",
        }}
      />
    </div>
  );
}
