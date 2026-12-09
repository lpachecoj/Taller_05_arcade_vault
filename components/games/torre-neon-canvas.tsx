"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { createTorreNeonEngine } from "@/lib/games/torre-neon/engine";
import {
  DEFAULT_SKIN,
  type GameCallbacks,
  type GameEngine,
  type GameHandle,
  type SkinId,
} from "@/lib/games/types";

/** Teclas disponibles (mismas que maneja el motor). */
const CONTROLS: { keys: string[]; action: string }[] = [
  { keys: ["←", "→"], action: "Mover" },
  { keys: ["↑", "X"], action: "Rotar" },
  { keys: ["↓"], action: "Bajar" },
  { keys: ["ESPACIO"], action: "Soltar" },
];

interface TorreNeonCanvasProps extends GameCallbacks {
  ref?: Ref<GameHandle>;
  skin?: SkinId;
}

/**
 * Monta el motor de TORRE NEÓN en un <canvas> de 800×600 lógicos con tamaño CSS fluido (4:3).
 * El motor se crea en useEffect y se destruye en la limpieza (React Strict Mode monta dos veces
 * en desarrollo, por eso `stop()` es obligatorio).
 */
export function TorreNeonCanvas({
  ref,
  onScore,
  onLives,
  onLevel,
  onGameOver,
  skin = DEFAULT_SKIN,
}: TorreNeonCanvasProps) {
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

    const engine = createTorreNeonEngine(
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
    <div className="tn-stage">
      <canvas
        ref={canvasRef}
        width={800}
        height={600}
        role="img"
        aria-label="Juego TORRE NEÓN: mueve la pieza con las flechas izquierda y derecha, rota con flecha arriba o X, baja con flecha abajo y déjala caer con la barra espaciadora"
        style={{
          display: "block",
          width: "100%",
          height: "auto",
          aspectRatio: "4 / 3",
        }}
      />
      {/* Leyenda de teclas en la zona libre a la izquierda del pozo (oculta en móvil por CSS) */}
      <div className="tn-controls">
        <p className="tn-controls-title">CONTROLES</p>
        <dl>
          {CONTROLS.map(({ keys, action }) => (
            <div key={action} style={{ display: "contents" }}>
              <dt>
                {keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
