import type { Metadata } from "next";
import { Suspense } from "react";
import { Library } from "@/components/library";
import { getGameStats } from "@/lib/scores";

export const metadata: Metadata = {
  // El template del layout raíz no aplica a la página de la misma carpeta
  title: { absolute: "Biblioteca · Arcade Vault" },
  description: "Explora la biblioteca de juegos arcade de Arcade Vault.",
};

export default function GamesPage() {
  return (
    <Suspense fallback={<Library stats={undefined} />}>
      <LibraryWithStats />
    </Suspense>
  );
}

// Lectura dinámica (sin caché) dentro de <Suspense>; null si Supabase no responde.
async function LibraryWithStats() {
  const stats = await getGameStats();
  return <Library stats={stats} />;
}
