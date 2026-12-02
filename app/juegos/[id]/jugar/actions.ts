"use server";

import { createClient } from "@/lib/supabase/server";

export type SubmitScoreResult =
  { ok: true } | { ok: false; error: "invalido" | "conexion" };

const MAX_SCORE = 9_999_999;
const MAX_NAME = 10;

export async function submitScore(input: {
  game: string;
  score: number;
  name: string;
}): Promise<SubmitScoreResult> {
  // El servidor es la fuente de verdad: se validan tipos y rangos siempre.
  const { game, score, name } = (input ?? {}) as Partial<typeof input>;
  if (typeof game !== "string" || game.length === 0 || game.length > 64) {
    return { ok: false, error: "invalido" };
  }
  if (
    typeof score !== "number" ||
    !Number.isInteger(score) ||
    score < 0 ||
    score > MAX_SCORE
  ) {
    return { ok: false, error: "invalido" };
  }
  if (typeof name !== "string") {
    return { ok: false, error: "invalido" };
  }
  const cleanName = name.trim();
  if (cleanName.length < 1 || cleanName.length > MAX_NAME) {
    return { ok: false, error: "invalido" };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("submit_score", {
      p_game_id: game,
      p_player_name: cleanName,
      p_score: score,
    });

    if (error) {
      // 22023 = validación de submit_score (juego, nombre o puntaje inválido).
      console.error("submitScore: el RPC devolvió un error", {
        code: error.code,
        message: error.message,
      });
      return {
        ok: false,
        error: error.code === "22023" ? "invalido" : "conexion",
      };
    }

    return { ok: true };
  } catch (e) {
    console.error(
      "submitScore: excepción al guardar",
      e instanceof Error ? e.message : "desconocida",
    );
    return { ok: false, error: "conexion" };
  }
}
