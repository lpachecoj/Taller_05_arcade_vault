# SPEC 04 — Integración de Supabase en Next.js

> **Status:** implementado
> **Depends on:** ninguna (no modifica pantallas de SPEC 01–03)
> **Date:** 2026-12-01
> **Objective:** Integrar Supabase en la app con `@supabase/ssr` (clientes de navegador y servidor, `proxy.ts` de refresco de sesión y endpoint de salud), sin crear tablas.

## Por qué existe esta spec

Las próximas specs (auth real, puntajes en base de datos, Realtime, Edge Functions) necesitan una base común: dependencias, variables de entorno, clientes con manejo de cookies y la estructura de migraciones. Esta spec deja esa base lista y comprobable, sin cambiar el comportamiento visible de la app. La sesión (`av_user`) y los puntajes (`av_scores`) siguen en `localStorage`.

`AGENTS.md` sigue vigente: antes de escribir código se leen en `node_modules/next/dist/docs/01-app/` las guías de `proxy` (antes `middleware`), Route Handlers, `cookies()` y `cacheComponents`.

## Alcance

**Dentro:**

- Dependencias `@supabase/supabase-js` y `@supabase/ssr`.
- Variables `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, documentadas en `.env.example`.
- `lib/supabase/env.ts`: lectura y validación de las variables.
- `lib/supabase/client.ts`: cliente de navegador (`createBrowserClient`).
- `lib/supabase/server.ts`: cliente de servidor (`createServerClient` + `cookies()`).
- `lib/supabase/proxy.ts` + `proxy.ts` en la raíz: refresco de la sesión de Supabase en cada request.
- `app/api/health/supabase/route.ts`: `GET` que comprueba la conexión con el proyecto.
- `supabase init`: `supabase/config.toml` y `supabase/migrations/` vacía (con `.gitkeep`).

**Fuera de alcance (specs futuras):**

- Tablas, migraciones con esquema, políticas RLS y tipos generados (`supabase gen types`).
- Autenticación real: `/acceso`, `SessionProvider` y `av_user` no cambian.
- Puntajes en base de datos: `av_scores` y el Salón no cambian.
- Realtime y Edge Functions.
- Clave secreta (`sb_secret_...`) o `service_role`.
- Stack local con Docker (`supabase start`).
- Tests automatizados.

## Modelo de datos

Esta spec no crea estructuras persistentes ni tablas. Solo añade este contrato:

```ts
// lib/supabase/env.ts
export interface SupabaseEnv {
  url: string;
  publishableKey: string;
}
export function getSupabaseEnv(): SupabaseEnv | null; // null si falta alguna variable

// lib/supabase/client.ts
export function createClient(): SupabaseClient; // navegador

// lib/supabase/server.ts
export async function createClient(): Promise<SupabaseClient>; // servidor, usa await cookies()

// lib/supabase/proxy.ts
export async function updateSession(
  request: NextRequest,
): Promise<NextResponse>;
```

Respuesta de `GET /api/health/supabase`:

| Caso                                     | HTTP | Cuerpo                                 |
| ---------------------------------------- | ---- | -------------------------------------- |
| Proyecto accesible                       | 200  | `{ "ok": true }`                       |
| Faltan variables                         | 503  | `{ "ok": false, "error": "config" }`   |
| Timeout, error de red o respuesta no 2xx | 503  | `{ "ok": false, "error": "conexion" }` |

Convenciones:

- Solo se usa la publishable key, que es pública por diseño y lleva prefijo `NEXT_PUBLIC_`. Ninguna clave secreta entra en el código ni en `.env.example`.
- `client.ts` y `server.ts` lanzan un error descriptivo si `getSupabaseEnv()` devuelve `null`. `proxy.ts` y el endpoint de salud **no** lanzan: el proxy deja pasar la request (`NextResponse.next()`) y el endpoint responde `"config"`.
- La respuesta del endpoint nunca incluye URL, claves ni el mensaje de error original. El detalle se registra con `console.error`.
- El endpoint consulta `${url}/auth/v1/health` con la cabecera `apikey`, `cache: "no-store"` y `AbortSignal.timeout(5000)`. No depende de ninguna tabla.

## Plan de implementación

Cada paso deja la app compilando y ejecutable (`npm run dev`).

1. Leer en `node_modules/next/dist/docs/01-app/` las guías de `proxy.md` (matcher, firma `export function proxy`), Route Handlers, `cookies()` y `cacheComponents`. Anotar restricciones, por ejemplo si el `GET` del Route Handler es dinámico por defecto.
2. Instalar `@supabase/supabase-js` y `@supabase/ssr`. Verificar en los tipos instalados las firmas de `createBrowserClient`, `createServerClient` (`cookies.getAll/setAll`) y `auth.getClaims`.
3. Añadir a `.env.example` el bloque de Supabase, con comentarios sobre de dónde salen los valores. Obtener la URL y la publishable key con el MCP (`get_project_url`, `get_publishable_keys`). El usuario las copia a `.env.local`, que no se commitea.
4. Crear `lib/supabase/env.ts`, `lib/supabase/client.ts` y `lib/supabase/server.ts`. En `server.ts`, `setAll` va en `try/catch` porque desde un Server Component no se pueden escribir cookies. Verificar con `npx tsc --noEmit`.
5. Crear `lib/supabase/proxy.ts` (`updateSession`: crea el cliente con las cookies del request y la respuesta, y llama a `auth.getClaims()`). Crear `proxy.ts` en la raíz, con un `matcher` que excluya `_next/static`, `_next/image`, `favicon.ico` e imágenes. Comprobar que todas las rutas existentes siguen respondiendo 200.
6. Crear `app/api/health/supabase/route.ts` según la tabla del modelo de datos. Probarlo con las variables correctas, sin variables y con una URL inválida.
7. Ejecutar `npx supabase init` (genera `supabase/config.toml` y su `.gitignore`) y añadir `supabase/migrations/.gitkeep`. No ejecutar `supabase link`, `db push` ni migraciones.

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript y `npm run lint` sin errores.
- [ ] `package.json` incluye `@supabase/supabase-js` y `@supabase/ssr` en `dependencies`.
- [ ] `.env.example` contiene `NEXT_PUBLIC_SUPABASE_URL=` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=` vacías y mantiene las variables de Resend. `.env.local` sigue ignorado por git.
- [ ] Con `.env.local` correcto, `GET /api/health/supabase` responde 200 con `{ "ok": true }`.
- [ ] Sin las variables de Supabase, `GET /api/health/supabase` responde 503 con `{ "ok": false, "error": "config" }` y las demás páginas siguen respondiendo 200.
- [ ] Con una URL de proyecto inexistente, el endpoint responde 503 con `{ "ok": false, "error": "conexion" }` en menos de 6 s.
- [ ] Ninguna respuesta del endpoint contiene la URL del proyecto ni la clave.
- [ ] `grep` de `sb_secret_` y `service_role` en el repositorio (excluyendo `node_modules` y `.next`) no encuentra nada.
- [ ] Existe `proxy.ts` en la raíz y no existe `middleware.ts`. Las peticiones a `/_next/static/*` no pasan por el proxy (según el `matcher`).
- [ ] `/`, `/games`, `/juegos/bloque-buster`, `/juegos/bloque-buster/jugar`, `/acceso`, `/salon` y `/about` responden 200, sin errores de hidratación en la consola.
- [ ] Login de invitado y con usuario, guardado de puntaje y formulario de contacto funcionan igual que antes (siguen en `localStorage` y Resend).
- [ ] Existen `supabase/config.toml` y `supabase/migrations/`, sin archivos `.sql`.
- [ ] El proyecto Supabase sigue sin tablas en `public` (`list_tables` devuelve vacío).

## Decisiones

- **Sí:** `@supabase/ssr` con clientes de navegador y servidor y `proxy.ts`. Es el patrón oficial para App Router y deja lista la base para el auth futuro sin rehacer nada.
- **No:** solo `@supabase/supabase-js`. No maneja cookies y habría que rehacerlo cuando llegue el auth.
- **Sí:** `proxy.ts` en lugar de `middleware.ts`. Next 16 deprecó `middleware`.
- **Sí:** el proxy deja pasar las requests si faltan las variables. Una configuración incompleta no debe tumbar toda la app mientras no haya funciones que dependan de Supabase.
- **Sí:** publishable key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). Es el formato actual de Supabase. La anon key legacy se descarta porque se está retirando.
- **No:** clave secreta o `service_role`. Nada en esta spec la necesita.
- **Sí:** endpoint `GET /api/health/supabase` contra `auth/v1/health`. Verifica la conexión real sin tablas y sin exponer datos.
- **No:** script de Node o solo build. El script no prueba la integración dentro de Next, y el build no comprueba la conexión.
- **Sí:** `supabase init` sin `link` ni migraciones. Deja la estructura `supabase/migrations/` que el usuario eligió para versionar el esquema.
- **Sí:** proyecto remoto del `.mcp.json`. No necesita Docker.
- **Sí:** error sin fallback. Una sola fuente de verdad. Aplica a las specs futuras.
- **Sí:** dividir el trabajo. El usuario quiere auth, puntajes, Realtime y Edge Functions, pero cada uno va en su propia spec. Esta es la primera.

## Riesgos

| Riesgo                                                                       | Mitigación                                                                                                                |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| API de `@supabase/ssr` distinta a la esperada (`getAll/setAll`, `getClaims`) | El paso 2 verifica contra los tipos instalados y la documentación oficial.                                                |
| `cacheComponents: true` y `cookies()` o `fetch` en el Route Handler          | El paso 1 lee la guía. El endpoint usa `cache: "no-store"` y no se ejecuta durante el render de páginas.                  |
| El proxy añade latencia a cada request                                       | El `matcher` excluye los estáticos. Sin sesión, `getClaims()` no hace una llamada de red.                                 |
| `auth/v1/health` rechaza la publishable key o cambia de ruta                 | El paso 6 lo prueba. La alternativa es la raíz de `rest/v1/` con la misma clave. Se registra en las decisiones si cambia. |
| `supabase init` necesita descargar la CLI vía `npx`                          | Es un paso aislado (7). Si falla, se crea `supabase/migrations/.gitkeep` a mano y se documenta.                           |
| `.env.example` pierde las variables de Resend al editarlo                    | El paso 3 añade un bloque nuevo sin tocar el existente. Hay un criterio de aceptación que lo comprueba.                   |

## Lo que **no** está en esta spec

- Tablas, RLS, migraciones con esquema y tipos generados.
- Autenticación real y cambios en `/acceso` o `SessionProvider`.
- Puntajes en base de datos.
- Realtime y Edge Functions.
- Stack local con Docker.
- Tests automatizados.

Cada punto, si llega, va en su propia spec.
