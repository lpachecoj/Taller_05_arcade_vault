"use client";

import { useState } from "react";
import Link from "next/link";
import { GAMES } from "@/lib/data";
import { formatDate } from "@/lib/format-date";
import type { GlobalRankingRow, RankingRow } from "@/lib/scores";
import { useSession } from "@/components/session-provider";

const fmt = (n: number) => n.toLocaleString("es-ES");

const GLOBAL = "global";
const SHOWN = 10; // se piden 50 filas por pestaña y se muestran 10

export interface SalonData {
  global: GlobalRankingRow[] | null;
  games: Record<string, RankingRow[] | null>;
}

// Fila normalizada para pintar tanto el ranking global como el de un juego
interface Row {
  rank: number;
  name: string;
  score: number;
  extra: string; // fecha (por juego) o nº de juegos (global)
}

const MSG_STYLE = {
  gridColumn: "1 / -1",
  textAlign: "center" as const,
  padding: "28px 16px",
  color: "var(--ink-dim)",
  fontSize: 12,
  letterSpacing: "0.14em",
};

function toRows(tab: string, data: SalonData): Row[] | null {
  if (tab === GLOBAL) {
    return (
      data.global?.map((r) => ({
        rank: r.rank,
        name: r.name,
        score: r.total,
        extra: String(r.games),
      })) ?? null
    );
  }
  return (
    data.games[tab]?.map((r) => ({
      rank: r.rank,
      name: r.name,
      score: r.score,
      extra: formatDate(r.date),
    })) ?? null
  );
}

/** `data` undefined = cargando. */
export function HallOfFame({ data }: { data: SalonData | undefined }) {
  const { user } = useSession();
  const [tab, setTab] = useState<string>(GLOBAL);
  const isGlobal = tab === GLOBAL;
  const game = GAMES.find((g) => g.id === tab);

  const all = data ? toRows(tab, data) : undefined; // undefined = cargando, null = error
  const rows = all?.slice(0, SHOWN) ?? [];
  const userName = user?.name.trim().toUpperCase();
  const mine = userName ? all?.find((r) => r.name === userName) : undefined;

  const slot = (i: number) => rows[i];
  const extraOf = (r: Row | undefined) =>
    !r ? "" : isGlobal ? `${r.extra} ${r.extra === "1" ? "JUEGO" : "JUEGOS"}` : r.extra;

  return (
    <div className="av-hall fade-in">
      <div className="hall-head">
        <h1>SALÓN DE LA FAMA</h1>
        <p className="pixel" style={{ fontSize: 10 }}>
          LOS NOMBRES QUE NUNCA SE BORRAN DE LA PANTALLA
        </p>
      </div>

      <div className="hall-tabs">
        <button
          type="button"
          className={"chip" + (isGlobal ? " active" : "")}
          onClick={() => setTab(GLOBAL)}
        >
          GLOBAL
        </button>
        {GAMES.map((g) => (
          <button
            key={g.id}
            type="button"
            className={"chip" + (tab === g.id ? " active" : "")}
            onClick={() => setTab(g.id)}
          >
            {g.title}
          </button>
        ))}
      </div>

      <div className="podium">
        <div className="podium-slot silver">
          <div className="rank-num">02</div>
          <div className="name">{slot(1)?.name ?? "—"}</div>
          <div className="score">{slot(1) ? fmt(slot(1).score) : "—"}</div>
          <div className="date">{extraOf(slot(1))}</div>
        </div>
        <div className="podium-slot gold">
          <div
            className="pixel"
            style={{ fontSize: 9, color: "var(--gold)", letterSpacing: "0.18em" }}
          >
            CAMPEÓN
          </div>
          <div className="rank-num" style={{ fontSize: 36, marginTop: 4 }}>
            01
          </div>
          <div className="name">{slot(0)?.name ?? "—"}</div>
          <div className="score" style={{ fontSize: 20 }}>
            {slot(0) ? fmt(slot(0).score) : "—"}
          </div>
          <div className="date">{extraOf(slot(0))}</div>
        </div>
        <div className="podium-slot bronze">
          <div className="rank-num">03</div>
          <div className="name">{slot(2)?.name ?? "—"}</div>
          <div className="score">{slot(2) ? fmt(slot(2).score) : "—"}</div>
          <div className="date">{extraOf(slot(2))}</div>
        </div>
      </div>

      <div className="hall-table">
        <div className="th">
          <div>RANGO</div>
          <div>JUGADOR</div>
          <div>PUNTUACIÓN</div>
          <div>{isGlobal ? "JUEGOS" : "FECHA"}</div>
        </div>
        {all === undefined ? (
          <div className="mono" style={MSG_STYLE}>
            CARGANDO…
          </div>
        ) : all === null ? (
          <div className="mono" style={MSG_STYLE}>
            RANKING NO DISPONIBLE
          </div>
        ) : rows.length === 0 ? (
          <div className="mono" style={MSG_STYLE}>
            AÚN NO HAY PUNTAJES
          </div>
        ) : (
          rows.map((r, i) => (
            <div
              key={tab + r.name}
              className={
                "tr" + (i === 0 ? " top1" : i === 1 ? " top2" : i === 2 ? " top3" : "")
              }
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <div className="rk">#{String(r.rank).padStart(2, "0")}</div>
              <div className="pl">{r.name}</div>
              <div className="sc">{fmt(r.score)}</div>
              <div className="dt">{r.extra}</div>
            </div>
          ))
        )}
        {mine && (
          <>
            <div className="tr you-label">
              ▸ TU MEJOR MARCA {isGlobal ? "GLOBAL" : `EN ${game?.title ?? ""}`}
            </div>
            <div className="tr you" style={{ animationDelay: `${rows.length * 50 + 50}ms` }}>
              <div className="rk" style={{ color: "var(--yellow)" }}>
                #{String(mine.rank).padStart(2, "0")}
              </div>
              <div className="pl" style={{ color: "var(--yellow)" }}>
                {mine.name}
              </div>
              <div
                className="sc"
                style={{ color: "var(--yellow)", textShadow: "0 0 6px rgba(245,255,0,0.5)" }}
              >
                {fmt(mine.score)}
              </div>
              <div className="dt">{mine.extra}</div>
            </div>
          </>
        )}
      </div>

      <div style={{ textAlign: "center", marginTop: 32 }}>
        <Link href="/games" className="btn lg">
          VOLVER A LA BIBLIOTECA
        </Link>
      </div>
    </div>
  );
}
