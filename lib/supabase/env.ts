export interface SupabaseEnv {
  url: string;
  publishableKey: string;
}

/**
 * Lee y valida las variables de Supabase.
 * Devuelve null si falta alguna.
 *
 * Next solo sustituye `process.env.NEXT_PUBLIC_*` en el bundle del navegador
 * cuando se accede con el nombre literal, por eso no se usa acceso dinámico.
 */
export function getSupabaseEnv(): SupabaseEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) return null;
  return { url, publishableKey };
}
