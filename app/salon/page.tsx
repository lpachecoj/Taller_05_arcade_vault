import type { Metadata } from "next";
import { Suspense } from "react";
import { HallOfFame, type SalonData } from "@/components/hall-of-fame";
import { GAMES } from "@/lib/data";
import { getGameRanking, getGlobalRanking } from "@/lib/scores";

export const metadata: Metadata = {
  title: "Salón de la Fama",
  description: "Los mejores marcadores de cada juego de Arcade Vault.",
};

export default function SalonPage() {
  return (
    <Suspense fallback={<HallOfFame data={undefined} />}>
      <HallOfFameWithData />
    </Suspense>
  );
}

// Lecturas dinámicas (sin caché) dentro de <Suspense>. Se piden 50 filas por
// pestaña: se muestran 10 y el resto sirve para calcular "TU MEJOR MARCA".
async function HallOfFameWithData() {
  const [global, ...perGame] = await Promise.all([
    getGlobalRanking(50),
    ...GAMES.map((g) => getGameRanking(g.id, 50)),
  ]);
  const data: SalonData = {
    global,
    games: Object.fromEntries(GAMES.map((g, i) => [g.id, perGame[i]])),
  };
  return <HallOfFame data={data} />;
}
