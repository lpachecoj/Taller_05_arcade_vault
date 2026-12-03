"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Juego } from "@/lib/data";
import { useSession } from "@/components/session-provider";
import { submitScore } from "@/app/juegos/[id]/jugar/actions";
import { GAME_REGISTRY } from "@/lib/games/registry";
import type { GameHandle } from "@/lib/games/types";

// Vidas fijas que muestra la simulación de los juegos no jugables
const LIVES = 3;

export function GamePlayer({ game }: { game: Juego }) {
  const { user } = useSession();
  const [score, setScore] = useState(0);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  // null = el jugador no ha editado el nombre; se usa el de la sesión (que carga tras montar)
  const [nameEdit, setNameEdit] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  // Juegos con motor real (registro): vidas y nivel vienen del motor
  const playable = GAME_REGISTRY[game.id];
  const isPlayable = !!playable;
  // Referencia estable del módulo (no se crea un componente durante el render)
  const GameComponent = playable?.Component;
  const [realLives, setRealLives] = useState(playable?.startLives ?? LIVES);
  const [realLevel, setRealLevel] = useState(1);
  const gameRef = useRef<GameHandle>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  const name = nameEdit ?? user?.name ?? "INVITADO";
  const level = isPlayable ? realLevel : 1 + Math.floor(score / 2500);
  const lives = isPlayable ? realLives : LIVES;
  const livesText =
    playable && !playable.usesLives ? "—" : "♥ ".repeat(lives).trim() || "—";
  const levelText =
    playable && !playable.usesLevel ? "—" : String(level).padStart(2, "0");

  // Pausa del motor: con PAUSA o con el modal de fin abiertos el juego está congelado
  useEffect(() => {
    if (isPlayable) gameRef.current?.setPaused(paused || over);
  }, [isPlayable, paused, over]);

  // Puntaje simulado (resto de juegos): Math.random solo corre dentro del efecto (cliente)
  useEffect(() => {
    if (isPlayable || over || paused) return;
    const t = setInterval(
      () => setScore((s) => s + Math.floor(10 + Math.random() * 90)),
      220,
    );
    return () => clearInterval(t);
  }, [isPlayable, over, paused]);

  // Tras pulsar un botón del HUD el foco vuelve al juego, para que Espacio no active el botón
  const refocusGame = () => {
    if (isPlayable) screenRef.current?.focus({ preventScroll: true });
  };

  const restart = () => {
    setScore(0);
    setRealLives(playable?.startLives ?? LIVES);
    setRealLevel(1);
    setPaused(false);
    setOver(false);
    setSaved(false);
    setSaving(false);
    setSaveError(false);
    gameRef.current?.restart();
    refocusGame();
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError(false);
    try {
      const res = await submitScore({ game: game.id, score, name });
      if (res.ok) setSaved(true);
      else setSaveError(true);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="av-player fade-in">
      <div className="player-hud">
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <div className="hud-stat">
            <div className="l">Jugador</div>
            <div className="v" style={{ color: "var(--ink)" }}>
              {name}
            </div>
          </div>
          <div className="hud-stat">
            <div className="l">Puntuación</div>
            <div className="v">{score.toLocaleString("es-ES")}</div>
          </div>
          <div className="hud-stat lives">
            <div className="l">Vidas</div>
            <div className="v">{livesText}</div>
          </div>
          <div className="hud-stat level">
            <div className="l">Nivel</div>
            <div className="v">{levelText}</div>
          </div>
        </div>
        <div className="hud-actions">
          <button
            type="button"
            className="btn yellow"
            onClick={() => {
              setPaused((p) => !p);
              refocusGame();
            }}
          >
            {paused ? "REANUDAR" : "PAUSA"}
          </button>
          <button
            type="button"
            className="btn magenta"
            onClick={() => {
              setOver(true);
              refocusGame();
            }}
          >
            FIN
          </button>
          <Link href={`/juegos/${game.id}`} className="btn ghost">
            SALIR
          </Link>
        </div>
      </div>

      <div
        className="crt"
        ref={screenRef}
        tabIndex={isPlayable ? -1 : undefined}
        style={isPlayable ? { outline: "none" } : undefined}
      >
        <div className="crt-screen">
          {GameComponent ? (
            <GameComponent
              ref={gameRef}
              onScore={setScore}
              onLives={setRealLives}
              onLevel={setRealLevel}
              onGameOver={(finalScore) => {
                setScore(finalScore);
                setOver(true);
              }}
            />
          ) : (
            <div className="game-arena">
              <div className="grid-floor"></div>
              <div className="enemy e1"></div>
              <div className="enemy e2"></div>
              <div className="enemy e3"></div>
              <div className="player-ship"></div>
            </div>
          )}
          {paused && (
            <div
              className="crt-content"
              style={{ background: "rgba(0,0,0,0.6)", zIndex: 5 }}
            >
              <div>
                <div className="pixel neon-yellow" style={{ fontSize: 22 }}>
                  EN PAUSA
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: 11,
                    color: "var(--ink-dim)",
                    marginTop: 10,
                    letterSpacing: "0.16em",
                  }}
                >
                  PULSA REANUDAR PARA CONTINUAR
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="crt-bottom">
          <span className="led">SEÑAL OK</span>
          <span>{game.title} · CRT-83 · 60 HZ</span>
          <span>CARGA · 1MB</span>
        </div>
      </div>

      {over && (
        <div className="modal-bd">
          <div className="modal">
            <h2>FIN DEL JUEGO</h2>
            <div className="final-label">PUNTUACIÓN FINAL</div>
            <div className="final">{score.toLocaleString("es-ES")}</div>
            {!saved ? (
              <div className="input-row">
                <input
                  value={name}
                  onChange={(e) =>
                    setNameEdit(e.target.value.toUpperCase().slice(0, 10))
                  }
                  placeholder="TUS INICIALES"
                />
                <button
                  type="button"
                  className="btn yellow"
                  onClick={save}
                  disabled={saving}
                >
                  {saving ? "GUARDANDO…" : "GUARDAR PUNTUACIÓN"}
                </button>
              </div>
            ) : (
              <div className="toast-saved">▸ PUNTUACIÓN GUARDADA_</div>
            )}
            {saveError && !saved && (
              <div
                className="mono"
                role="alert"
                style={{
                  color: "var(--magenta)",
                  fontSize: 12,
                  letterSpacing: "0.12em",
                  marginTop: 10,
                }}
              >
                NO SE PUDO GUARDAR · REINTENTA
              </div>
            )}
            <div className="actions">
              <button type="button" className="btn" onClick={restart}>
                JUGAR DE NUEVO
              </button>
              <Link href="/games" className="btn magenta">
                VOLVER AL VAULT
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
