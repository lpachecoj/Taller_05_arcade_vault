import { connection } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

const TIMEOUT_MS = 5000;

/**
 * Comprueba la conexión con el proyecto de Supabase.
 * La respuesta nunca incluye la URL, las claves ni el error original.
 */
export async function GET() {
  // Con cacheComponents un GET sin datos de runtime podría prerenderizarse en build.
  await connection();

  const env = getSupabaseEnv();
  if (!env) {
    return Response.json({ ok: false, error: "config" }, { status: 503 });
  }

  try {
    const res = await fetch(`${env.url.replace(/\/+$/, "")}/auth/v1/health`, {
      headers: { apikey: env.publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      console.error(
        `[health/supabase] respuesta no 2xx: ${res.status} ${res.statusText}`,
      );
      return Response.json({ ok: false, error: "conexion" }, { status: 503 });
    }

    return Response.json({ ok: true });
  } catch (error) {
    console.error("[health/supabase] fallo de conexión:", error);
    return Response.json({ ok: false, error: "conexion" }, { status: 503 });
  }
}
