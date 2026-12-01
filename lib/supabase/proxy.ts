import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./env";

/**
 * Refresca la sesión de Supabase en cada request.
 * Si faltan las variables de entorno deja pasar la request sin tocarla.
 */
export async function updateSession(
  request: NextRequest,
): Promise<NextResponse> {
  const env = getSupabaseEnv();
  if (!env) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  try {
    // No colocar lógica entre createServerClient y getClaims: refresca el token si hace falta.
    await supabase.auth.getClaims();
  } catch (error) {
    // Un fallo de Supabase no debe tumbar la app.
    console.error("[supabase/proxy] getClaims falló:", error);
  }

  return response;
}
