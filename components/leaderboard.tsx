import type { RankingRow } from "@/lib/scores";
import { formatDate } from "@/lib/format-date";

const MSG_STYLE = {
  fontSize: 11,
  color: "var(--ink-dim)",
  letterSpacing: "0.14em",
  padding: "24px 0",
  textAlign: "center" as const,
};

/** `rows` es null cuando Supabase no responde; `loading` es el fallback de Suspense. */
export function Leaderboard({
  rows,
  loading = false,
}: {
  rows: RankingRow[] | null;
  loading?: boolean;
}) {
  return (
    <div className="leaderboard">
      <h3>MEJORES PUNTUACIONES</h3>
      {loading ? (
        <div className="mono" style={MSG_STYLE}>
          CARGANDO…
        </div>
      ) : rows === null ? (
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
            key={r.name}
            className={
              "lb-row" + (i === 0 ? " top1" : i === 1 ? " top2" : i === 2 ? " top3" : "")
            }
          >
            <div className="rk">#{String(r.rank).padStart(2, "0")}</div>
            <div className="pl">
              {r.name}
              <div
                style={{ fontSize: 10, color: "var(--ink-faint)", letterSpacing: "0.1em" }}
              >
                {formatDate(r.date)}
              </div>
            </div>
            <div className="sc">{r.score.toLocaleString("es-ES")}</div>
          </div>
        ))
      )}
    </div>
  );
}
