import { unstable_rethrow } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export interface RankingRow {
  rank: number;
  name: string;
  score: number;
  date: string; // ISO 8601 (achieved_at)
}

export interface GlobalRankingRow {
  rank: number;
  name: string;
  total: number;
  games: number;
}

export interface GameStats {
  plays: number;
  best: number;
}

interface GameRankingDb {
  rank: number;
  player_name: string;
  score: number;
  achieved_at: string;
}

interface GlobalRankingDb {
  rank: number;
  player_name: string;
  total_score: number;
  games_played: number;
}

interface GameStatsDb {
  game_id: string;
  plays: number;
  best_score: number;
}

// Todas las lecturas devuelven null si faltan las variables de Supabase o la
// consulta falla (el detalle se registra con console.error). La UI degrada.

export async function getGameRanking(
  gameId: string,
  limit = 10,
): Promise<RankingRow[] | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("game_ranking")
      .select("rank, player_name, score, achieved_at")
      .eq("game_id", gameId)
      .order("rank", { ascending: true })
      .limit(limit)
      .overrideTypes<GameRankingDb[], { merge: false }>();
    if (error) throw error;
    return data.map((r) => ({
      rank: Number(r.rank),
      name: r.player_name,
      score: r.score,
      date: r.achieved_at,
    }));
  } catch (e) {
    // No tragar las señales internas de Next (p. ej. cookies() durante el prerender)
    unstable_rethrow(e);
    console.error("getGameRanking:", e);
    return null;
  }
}

export async function getGlobalRanking(
  limit = 10,
): Promise<GlobalRankingRow[] | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("global_ranking")
      .select("rank, player_name, total_score, games_played")
      .order("rank", { ascending: true })
      .limit(limit)
      .overrideTypes<GlobalRankingDb[], { merge: false }>();
    if (error) throw error;
    return data.map((r) => ({
      rank: Number(r.rank),
      name: r.player_name,
      total: Number(r.total_score),
      games: r.games_played,
    }));
  } catch (e) {
    // No tragar las señales internas de Next (p. ej. cookies() durante el prerender)
    unstable_rethrow(e);
    console.error("getGlobalRanking:", e);
    return null;
  }
}

export async function getGameStats(): Promise<Record<
  string,
  GameStats
> | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("game_stats")
      .select("game_id, plays, best_score")
      .overrideTypes<GameStatsDb[], { merge: false }>();
    if (error) throw error;
    const stats: Record<string, GameStats> = {};
    for (const r of data) {
      stats[r.game_id] = { plays: r.plays, best: r.best_score };
    }
    return stats;
  } catch (e) {
    // No tragar las señales internas de Next (p. ej. cookies() durante el prerender)
    unstable_rethrow(e);
    console.error("getGameStats:", e);
    return null;
  }
}
