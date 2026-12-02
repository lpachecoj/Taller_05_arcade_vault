"use client";

import { useRef, type MouseEvent } from "react";
import Link from "next/link";
import type { Juego } from "@/lib/data";
import type { GameStats } from "@/lib/scores";

const BTN_CLASS: Record<Juego["color"], string> = {
  cyan: "",
  green: "",
  magenta: " magenta",
  yellow: " yellow",
};

/** `stats` ausente (cargando, sin conexión o sin datos) muestra "—". */
export function GameCard({
  game,
  stats,
}: {
  game: Juego;
  stats?: GameStats;
}) {
  const tiltRef = useRef<HTMLAnchorElement>(null);

  const onMove = (e: MouseEvent<HTMLAnchorElement>) => {
    const el = tiltRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `translateY(-6px) rotateX(${-py * 6}deg) rotateY(${px * 8}deg)`;
  };

  const onLeave = () => {
    const el = tiltRef.current;
    if (el) el.style.transform = "";
  };

  // La tarjeta completa es el enlace; "JUGAR" es un span para no anidar
  // elementos interactivos dentro de <a>.
  return (
    <Link
      ref={tiltRef}
      href={`/juegos/${game.id}`}
      className="card"
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      <div className="cover">
        <div className={"cover-bg " + game.cover}></div>
        <div className="label">{game.cat}</div>
      </div>
      <div className="meta">
        <div className="title">{game.title}</div>
        <div className="desc">{game.short}</div>
        <div className="row">
          <div className="score-badge">
            <span>MEJOR PUNTUACIÓN</span>
            <b>{stats && stats.plays > 0 ? stats.best.toLocaleString("es-ES") : "—"}</b>
          </div>
          <span className={"btn" + BTN_CLASS[game.color]}>JUGAR</span>
        </div>
      </div>
    </Link>
  );
}
