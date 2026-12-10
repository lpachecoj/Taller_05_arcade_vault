"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { createFroggerEngine } from "@/lib/games/frogger/engine";
import {
  DEFAULT_SKIN,
  type GameCallbacks,
  type GameEngine,
  type GameHandle,
  type SkinId,
} from "@/lib/games/types";

interface FroggerCanvasProps extends GameCallbacks {
  ref?: Ref<GameHandle>;
  skin?: SkinId;
}

/**
 * Monta el motor de FROGGER en un <canvas> de 640×560 lógicos con tamaño CSS fluido (8:7).
 * El motor se crea en useEffect y se destruye en la limpieza (React Strict Mode monta dos veces
 * en desarrollo, por eso `stop()` es obligatorio).
 */
export function FroggerCanvas({
  ref,
  onScore,
  onLives,
  onLevel,
  onGameOver,
  skin = DEFAULT_SKIN,
}: FroggerCanvasProps) {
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

    const engine = createFroggerEngine(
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

  // El marco del reproductor (.crt-screen) es 4:3 y recorta lo que sobresale; el mapa es 8:7
  // (más alto), así que se ajusta al alto del marco y se centra con franjas laterales.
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
        width={640}
        height={560}
        role="img"
        aria-label="Juego FROGGER: salta con las flechas para cruzar la carretera y el río y llenar las cinco bocas de la fila superior"
        style={{
          display: "block",
          height: "100%",
          width: "auto",
          maxWidth: "100%",
          aspectRatio: "8 / 7",
        }}
      />
    </div>
  );
}
