import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GAMES } from "@/lib/data";
import { Leaderboard } from "@/components/leaderboard";
import { getGameRanking, getGameStats } from "@/lib/scores";

export function generateStaticParams() {
  return GAMES.map((g) => ({ id: g.id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/juegos/[id]">): Promise<Metadata> {
  const { id } = await params;
  const game = GAMES.find((g) => g.id === id);
  if (!game) return { title: "Juego no encontrado" };
  return { title: game.title, description: game.short };
}

// La página no lee `params`: lo hace el hijo dentro de <Suspense>, para que el
// App Shell no quede atado a una URL (ver guía de Partial Prefetching).
export default function GameDetailPage({ params }: PageProps<"/juegos/[id]">) {
  return (
    <Suspense fallback={<div className="av-detail" />}>
      <GameDetail params={params} />
    </Suspense>
  );
}

async function GameDetail({ params }: Pick<PageProps<"/juegos/[id]">, "params">) {
  const { id } = await params;
  const game = GAMES.find((g) => g.id === id);
  if (!game) notFound();

  return (
    <div className="av-detail fade-in">
      <div>
        <div className="detail-cover">
          <div className={"cover-bg " + game.cover}></div>
        </div>
        <div style={{ marginTop: 20 }} className="detail-info">
          <div className="detail-tags">
            <span>{game.cat}</span>
            <span>1 JUGADOR</span>
            <span>TECLADO / TÁCTIL</span>
            <span>RETRO 1985</span>
          </div>
          <h2 className="neon-cyan">{game.title}</h2>
          <p>{game.long}</p>
          <div className="stat-strip">
            <Suspense fallback={<GameStatCells stats={undefined} />}>
              <GameStatCellsLoader gameId={game.id} />
            </Suspense>
            <div>
              <div className="l">Dificultad</div>
              <div
                className="v"
                style={{ color: "var(--yellow)", textShadow: "0 0 6px rgba(245,255,0,0.5)" }}
              >
                ★ ★ ★ ☆ ☆
              </div>
            </div>
          </div>
          <div className="detail-actions">
            <Link href={`/juegos/${game.id}/jugar`} className="btn xl pulse">
              ▶ JUGAR AHORA
            </Link>
            <Link href="/games" className="btn ghost lg">
              VOLVER AL VAULT
            </Link>
          </div>
        </div>
      </div>

      <aside>
        <Suspense fallback={<Leaderboard rows={[]} loading />}>
          <GameLeaderboard gameId={game.id} />
        </Suspense>
      </aside>
    </div>
  );
}

// Lecturas dinámicas (sin caché): siempre frescas, dentro de <Suspense>.
async function GameStatCellsLoader({ gameId }: { gameId: string }) {
  const stats = await getGameStats();
  return <GameStatCells stats={stats?.[gameId] ?? null} />;
}

/** `undefined` = cargando, `null` = no disponible. */
function GameStatCells({
  stats,
}: {
  stats: { plays: number; best: number } | null | undefined;
}) {
  const fmt = (n: number | undefined) =>
    n === undefined ? "—" : n.toLocaleString("es-ES");
  return (
    <>
      <div>
        <div className="l">Partidas</div>
        <div className="v">{fmt(stats?.plays)}</div>
      </div>
      <div>
        <div className="l">Mejor global</div>
        <div
          className="v"
          style={{ color: "var(--magenta)", textShadow: "0 0 6px rgba(255,0,110,0.5)" }}
        >
          {fmt(stats?.best)}
        </div>
      </div>
    </>
  );
}

async function GameLeaderboard({ gameId }: { gameId: string }) {
  const rows = await getGameRanking(gameId, 10);
  return <Leaderboard rows={rows} />;
}
